"""Turn a folder of photos into an upright 3D scene, on this computer and for free.

Usage: .venv-reconstruction/bin/python scripts/reconstruct_room.py PHOTOS OUTPUT [--splats]

PHOTOS holds 8 to 100 overlapping photos of one room in one era.
OUTPUT is a new folder outside the Git repository. It will contain:
  room.room.json  measured points, for "Open a scene" in the app
  room.spz        a fuller Gaussian splat scene, with --splats
  view.json       a starting camera for either scene
  report.txt      which photos were used, and what to photograph next
  report.json     the same report as data
Photos are never uploaded. The first run downloads two small open models, and
--splats downloads the free Brush program. Both are checked against fixed checksums.
"""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import shutil
import sys
import time

import numpy as np
import pycolmap

from reconstruction import consistency, matching, orient, photos as photo_files, report as reporting, splats

LIMITATIONS = ('Sparse measured points. Not a dense mesh or Gaussian splat. Unseen surfaces are absent. '
               'Up is estimated from the photos, and size is not to scale.')
REPOSITORY = Path(__file__).resolve().parents[1]
MAX_POINTS = 250_000  # the app's limit


def choose_matcher(name, progress):
    if name == 'sift':
        return None, 'SIFT'
    try:
        matcher = matching.LearnedMatcher()
        return matcher, matcher.name + ' + SIFT'
    except Exception as error:  # offline, blocked or unsupported: a weaker result beats none
        progress('using the simpler matcher', reason=str(error))
        return None, f'SIFT, because the better matcher was unavailable ({error})'


def verified_links(database_path):
    """Map each working photo name to {other name: verified matches}."""
    links = defaultdict(dict)
    with pycolmap.Database.open(database_path) as database:
        for a, b, matches in matching.verified_pairs(database):
            links[a][b] = links[b][a] = len(matches)
    return links


def solve(database, images, sparse, minutes):
    options = pycolmap.IncrementalPipelineOptions()
    options.num_threads = matching.threads()
    options.ba_use_gpu = False
    options.min_model_size = 3
    options.max_runtime_seconds = max(1, int(minutes*60))
    options.random_seed = 1
    shutil.rmtree(sparse, ignore_errors=True)
    sparse.mkdir()
    models = pycolmap.incremental_mapping(database, images, sparse, options=options)
    return max(models.values(), key=lambda m: (m.num_reg_images(), m.num_points3D()), default=None)


def solve_consistently(database, images, output, supports, progress, minutes=20, rounds=8):
    """Solve, then look for photos in doubtful places and solve again without weak links.

    Returns the model and the names of photos that looked doubtful at some point.
    """
    if not supports:
        progress('working out camera positions')
        return solve(database, images, output / 'sparse', minutes), set()
    order = {name: i for i, name in enumerate(sorted({n for pair in supports for n in pair},
                                                      key=lambda n: Path(n).stem))}
    strikes, model, found = Counter(), None, set()
    deadline = time.time() + minutes*60
    trimmed = output / 'features-checked.db'
    for attempt in range(1, rounds+1):
        progress('working out camera positions', attempt=attempt)
        shutil.copy(database, trimmed)
        with pycolmap.Database.open(trimmed) as db:
            ids = {image.name: image.image_id for image in db.read_all_images()}
            for a, b in consistency.links_to_cut(supports, order, strikes):
                db.delete_two_view_geometry(ids[a], ids[b])
        model = solve(trimmed, images, output / 'sparse', (deadline-time.time())/60)
        found = consistency.doubtful_photos(model) if model else set()
        strikes.update(found)
        if not found or time.time() > deadline:
            break
    # Out of tries. Better to leave a photo out than to show it in the wrong place.
    for name in found:
        image = model.find_image_with_name(name)
        model.deregister_frame(image.frame_id)
    return model, set(strikes)


def placed_cameras(model):
    """(name, center, camera-to-world rotation, tan half width, tan half height)."""
    cameras = []
    for image_id in model.reg_image_ids():
        image = model.image(image_id)
        camera = image.camera
        cameras.append((image.name, image.projection_center(),
                        image.cam_from_world().rotation.matrix().T,
                        camera.width/2/camera.mean_focal_length(),
                        camera.height/2/camera.mean_focal_length()))
    return sorted(cameras, key=lambda c: c[0])


def measured_points(model):
    points = [p for p in model.points3D.values() if p.error <= 3 and p.track.length() >= 3]
    if len(points) < 100:
        raise ValueError('Too few measured points to show a useful room. See report.txt.')
    return np.array([p.xyz for p in points]), np.array([p.color for p in points])


def reconstruct(input_dir: Path, output: Path, matcher='best', train_splats=False,
                splat_steps=7000, splat_resolution=1200, splat_minutes=60):
    paths, skipped = photo_files.find_photos(input_dir)
    if output.exists():
        raise ValueError('Choose a new output folder to preserve previous runs.')
    if REPOSITORY in output.parents:
        raise ValueError('Choose an output folder outside the repository, so photos cannot be committed.')
    output.mkdir(parents=True)
    started = time.time()

    def write(name, data, **options):
        temporary = output / (name + '.tmp')
        temporary.write_text(json.dumps(data, **options))
        temporary.replace(output / name)

    def progress(stage, **extra):
        line = {'stage': stage, 'elapsedSeconds': round(time.time()-started, 1), **extra}
        write('progress.json', line, indent=2)
        print(json.dumps(line), flush=True)

    report = {'summary': None, 'scene': {}, 'photos': [], 'skippedFiles': skipped}

    def save_report():
        write('report.json', report, indent=2)
        (output / 'report.txt').write_text(reporting.as_text(report))

    try:
        progress('preparing', imageCount=len(paths))
        images = output / 'images'
        photos = photo_files.prepare(paths, images)
        write('sources.json', [{'name': p.source, 'sha256': p.sha256} for p in photos], indent=2)

        chosen, method = choose_matcher(matcher, progress)
        database = output / 'features.db'
        features, supports = matching.build_database(database, images, photos, chosen, progress)
        chosen = None  # frees up to 3 GB before the next stages
        links = verified_links(database)
        model, unclear = solve_consistently(database, images, output, supports, progress)
        placed = {}
        if model:
            for image_id in model.reg_image_ids():
                image = model.image(image_id)
                seen = [model.point3D(p.point3D_id).error for p in image.points2D if p.has_point3D()]
                placed[image.name] = {'points': len(seen),
                                      'errorPixels': round(float(np.mean(seen)), 2) if seen else None}
        report['photos'] = reporting.photo_rows(photos, features, links, placed, unclear)
        report['summary'] = reporting.summarize(report['photos'])
        report['scene'] = {
            'Matching': method,
            'Position check': ('done; photos in contradictory places were left out' if supports else
                               'not available with SIFT alone, so repeated furniture may be misplaced')}
        save_report()
        if not model:
            raise ValueError('No photos could be placed together. See report.txt.')

        progress('turning the room upright')
        xyz, _ = measured_points(model)
        scale, rotation, translation, evidence = orient.upright_transform(
            xyz, [c[2] for c in placed_cameras(model)])
        model.transform(pycolmap.Sim3d(scale, pycolmap.Rotation3d(rotation), translation))
        xyz, rgb = measured_points(model)
        keep = orient.keep_mask(xyz)
        xyz, rgb = xyz[keep], rgb[keep]
        if len(xyz) > MAX_POINTS:
            chosen_points = np.random.default_rng(0).choice(len(xyz), MAX_POINTS, False)
            xyz, rgb = xyz[chosen_points], rgb[chosen_points]
        cameras = placed_cameras(model)
        view = orient.start_view(xyz, cameras)
        covered = reporting.viewing_directions([(c[2], np.arctan(c[3])) for c in cameras])
        report['summary'] = reporting.summarize(report['photos'], covered)
        report['scene'].update({
            'Measured points': len(xyz),
            'Camera roll left after leveling (degrees)': evidence['cameraRollDegrees'],
            'Leveling correction from flat surfaces (degrees)': evidence['surfaceCorrectionDegrees']})

        scene = {
            'format': 'afterimage-points-v1', 'title': 'Local photo reconstruction',
            'method': f'COLMAP structure from motion on this computer, {method.split(",")[0]}',
            'registeredImages': len(placed), 'inputImages': len(photos),
            'points': [[*p, *c] for p, c in zip(np.round(xyz, 4).tolist(), rgb.tolist())],
            'limitations': LIMITATIONS}
        if view:
            scene['startView'] = view[0]
            source = {p.working: p.source for p in photos}
            report['scene']['Opening view taken from'] = source[view[1]]
            write('view.json', view[0], indent=2)
        write('room.room.json', scene, separators=(',', ':'))
        model.export_PLY(output / 'room.ply')
        upright = output / 'sparse-upright'
        upright.mkdir()
        model.write(upright)
        save_report()

        if train_splats:
            report['splat'] = make_splats(model, images, output, xyz, splat_steps,
                                          splat_resolution, splat_minutes, progress)
            save_report()
        progress('ready', registeredImages=len(placed), inputImages=len(photos), pointCount=len(xyz),
                 sceneFile='room.room.json',
                 **({'splat': report['splat']['status']} if train_splats else {}))
        print('\n' + reporting.as_text(report))
    except Exception as error:
        progress('failed', error=str(error))
        raise
    return report


def make_splats(model, images, output, xyz, steps, resolution, minutes, progress):
    """Train splats in the upright space. Failure never affects the point scene."""
    progress('preparing splats')
    dataset, upright = output / 'splat-input', output / 'sparse-upright'
    started = time.time()
    try:
        brush = splats.find_brush()
        pycolmap.undistort_images(dataset, upright, images)
        trained, step, timed_out = splats.train(brush, dataset, output / 'splat', steps, resolution,
                                                minutes, progress)
        cleaned = splats.clean(trained, xyz)
        splats.write_spz(output / 'room.spz', cleaned)
    except splats.SplatsUnavailable as error:
        return {'status': 'blocked', 'detail': str(error)}
    except Exception as error:
        return {'status': 'failed', 'detail': str(error)}
    finally:
        shutil.rmtree(dataset, ignore_errors=True)
    size = (output / 'room.spz').stat().st_size/1e6
    note = f' It stopped at the {minutes}-minute limit.' if timed_out else ''
    return {'status': 'ready', 'steps': step, 'splats': len(cleaned['position']),
            'seconds': round(time.time()-started),
            'detail': f'room.spz has {len(cleaned["position"]):,} splats, {size:.1f} MB, '
                      f'after {step} of {steps} steps.{note}'}


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('photos', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--matcher', choices=['best', 'sift'], default='best',
                        help='sift needs no download but places fewer photos')
    parser.add_argument('--splats', action='store_true', help='also train a splat scene (room.spz)')
    parser.add_argument('--splat-steps', type=int, default=7000)
    parser.add_argument('--splat-resolution', type=int, default=1200, help='longest photo side in pixels')
    parser.add_argument('--splat-minutes', type=float, default=60, help='stop training after this long')
    args = parser.parse_args()
    pycolmap.logging.minloglevel = pycolmap.logging.Level.ERROR.value
    try:
        reconstruct(args.photos.resolve(), args.output.resolve(), args.matcher, args.splats,
                    args.splat_steps, args.splat_resolution, args.splat_minutes)
    except ValueError as error:
        sys.exit(f'Could not build the room: {error}')


if __name__ == '__main__':
    main()
