#!/usr/bin/env python3
"""Turn one photograph into a room you can look around, on this computer.

    python scripts/photo_to_room.py PHOTO_FOLDER OUTPUT_FOLDER

Depth Anything V2 Small (Apache-2.0, run with onnxruntime) estimates how far
each part of the photo is from the camera. Every pixel then becomes a small
splat at that distance, so the photo stands in 3D. Nothing is invented behind
objects: places the photo never showed stay dark. Leaning and looking around
works; walking far from where the photo was taken shows the gaps.

With several photos, the sharpest is used and the report says so. For a full
room, use 8 or more overlapping photos with reconstruct_room.py instead.

Output matches reconstruct_room.py, so the app opens it the same way:
  room.spz, room.room.json, view.json, report.json, report.txt, progress.json
"""
import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reconstruction.matching import cache_dir, download, threads  # noqa: E402
from reconstruction.photos import PHOTO_TYPES, focal_in_pixels, sharpness  # noqa: E402
from reconstruction.splats import write_spz  # noqa: E402

register_heif_opener()

MODEL_URL = 'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx'
MODEL_SHA256 = 'afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c'
MODEL_INPUT = 518           # the model's native size; both sides must be multiples of 14
SPLAT_EDGE = 900            # long edge of the splat grid, about 540k splats for a 3:2 photo; matches the browser
NEAR, FAR = 0.8, 7.0        # metres: a guess for the nearest and farthest part of a room
DEFAULT_FOV = 60            # horizontal degrees when the photo records no focal length
EDGE_JUMP = 0.06            # log-depth step between neighbours treated as an object edge
SH_C0 = 0.28209479177387814


def pick_photo(folder: Path):
    files = sorted(f for f in folder.iterdir() if f.is_file() and not f.name.startswith('.'))
    photos = [f for f in files if f.suffix.lower() in PHOTO_TYPES]
    skipped = [f.name for f in files if f.suffix.lower() not in PHOTO_TYPES]
    if not photos:
        raise ValueError('No photo found. Choose a JPG, PNG or HEIC photo.')
    loaded = []
    for path in photos:
        try:
            with Image.open(path) as original:
                exif = original.getexif()
                image = ImageOps.exif_transpose(original).convert('RGB')
        except OSError as error:
            raise ValueError(f'Could not read {path.name}: {error}') from error
        loaded.append((sharpness(image), path, image, exif))
    loaded.sort(key=lambda item: -item[0])
    return loaded, skipped


def estimate_depth(image: Image.Image):
    """Relative depth from one photo: larger values are closer (inverse depth)."""
    import onnxruntime
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = threads()
    model = download(MODEL_URL, MODEL_SHA256, cache_dir() / 'depth-anything-v2-small.onnx')
    session = onnxruntime.InferenceSession(str(model), options, providers=['CPUExecutionProvider'])
    w, h = image.size
    scale = MODEL_INPUT / min(w, h)
    size = (max(14, round(w*scale/14)*14), max(14, round(h*scale/14)*14))
    pixels = np.asarray(image.resize(size, Image.BICUBIC), np.float32) / 255
    pixels = (pixels - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    batch = pixels.transpose(2, 0, 1)[None].astype(np.float32)
    name = session.get_inputs()[0].name
    disparity = session.run(None, {name: batch})[0].reshape(size[1], size[0])
    return disparity.astype(np.float32)


def to_metres(disparity):
    """Map relative inverse depth onto NEAR..FAR, keeping its near/far ordering."""
    low, high = np.percentile(disparity, [2, 98])
    share = np.clip((disparity - low) / max(high - low, 1e-6), 0, 1)
    return 1 / (share * (1/NEAR - 1/FAR) + 1/FAR)


def photo_splats(image: Image.Image, depth, fov_x):
    """One splat per grid pixel, in viewer axes: x right, y up, z back (camera looks along -z)."""
    w, h = image.size
    scale = SPLAT_EDGE / max(w, h)
    gw, gh = max(2, round(w*scale)), max(2, round(h*scale))
    color = np.asarray(image.resize((gw, gh), Image.LANCZOS), np.float32) / 255
    d = np.asarray(Image.fromarray(depth).resize((gw, gh), Image.BILINEAR), np.float32)
    focal = gw / 2 / np.tan(np.radians(fov_x) / 2)
    u, v = np.meshgrid(np.arange(gw) + .5, np.arange(gh) + .5)
    x, y = (u - gw/2) / focal * d, -(v - gh/2) / focal * d
    position = np.stack([x, y, -d], axis=-1)

    # Drop splats on object edges, where a pixel sits between a near and a far surface.
    # They would otherwise stretch into a curtain; a dark gap is the honest result.
    log_d = np.log(d)
    jump = np.zeros_like(log_d)
    jump[:, 1:] = np.maximum(jump[:, 1:], np.abs(np.diff(log_d, axis=1)))
    jump[:, :-1] = np.maximum(jump[:, :-1], np.abs(np.diff(log_d, axis=1)))
    jump[1:] = np.maximum(jump[1:], np.abs(np.diff(log_d, axis=0)))
    jump[:-1] = np.maximum(jump[:-1], np.abs(np.diff(log_d, axis=0)))
    keep = (jump < EDGE_JUMP).reshape(-1)

    footprint = (d / focal).reshape(-1)
    n = gw * gh
    splats = {
        'position': position.reshape(n, 3),
        'color': (color.reshape(n, 3) - .5) / SH_C0,
        'opacity': np.full(n, 4.0),  # logit: nearly opaque
        'scale': np.log(np.repeat(footprint[:, None] * .75, 3, axis=1)),
        'rotation': np.tile([1.0, 0, 0, 0], (n, 1)),
    }
    splats = {name: value[keep] for name, value in splats.items()}
    return splats, (gw, gh), float(keep.mean())


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('photos', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    started = time.time()

    def write(name, data, **options):
        temporary = output / (name + '.tmp')
        temporary.write_text(json.dumps(data, **options))
        temporary.replace(output / name)

    def progress(stage, **extra):
        write('progress.json', {'stage': stage, 'elapsedSeconds': round(time.time()-started, 1), **extra}, indent=2)

    progress('preparing')
    loaded, skipped = pick_photo(args.photos)
    _, chosen, image, exif = loaded[0]
    image.thumbnail((1600, 1600))
    focal = focal_in_pixels(exif, max(image.size))
    fov_x = float(np.degrees(2*np.arctan(image.size[0] / 2 / focal))) if focal else DEFAULT_FOV
    fov_x = float(np.clip(fov_x, 30, 110))

    progress('estimating depth')
    depth = to_metres(estimate_depth(image))
    progress('preparing splats')
    splats, grid, kept = photo_splats(image, depth, fov_x)
    write_spz(output / 'room.spz', splats)

    # A light point version for picking and as a fallback, in the same axes.
    every = max(1, len(splats['position']) // 60000)
    rgb = np.clip((splats['color'][::every] * SH_C0 + .5) * 255, 0, 255).round().astype(int)
    points = [[*map(lambda c: round(float(c), 4), p), *map(int, c)] for p, c in zip(splats['position'][::every], rgb)]
    write('room.room.json', {'format': 'afterimage-points-v1', 'title': 'Room from one photo',
                             'method': 'Depth Anything V2 Small depth from one photo, on this computer',
                             'registeredImages': 1, 'inputImages': len(loaded), 'points': points})
    middle = float(np.median(depth))
    # Start where the photo was taken and turn only a little from there (see orbit in src/scene/types.ts).
    write('view.json', {'camera': [0, 0, round(.05*middle, 4)], 'target': [0, 0, round(-middle, 4)], 'orbit': 0.25}, indent=2)

    size_mb = (output / 'room.spz').stat().st_size / 1e6
    advice = ['This room comes from one photo, so only what the camera saw is there. Look around from near where it was taken; moving far away shows the gaps.',
              'For a room you can walk through, add 8 or more overlapping photos of the same room.']
    if len(loaded) > 1:
        advice.insert(0, f'Used the sharpest of the {len(loaded)} photos. Each photo of a room can become its own scene.')
    photos = [{'photo': path.name, 'used': path == chosen, 'sharpness': round(score, 1),
               **({'reason': 'Single-photo mode uses one photo.'} if path != chosen else {})}
              for score, path, _, _ in loaded]
    report = {
        'summary': {'usedPhotos': 1, 'totalPhotos': len(loaded), 'verdict': 'single photo', 'advice': advice,
                    'directionsPhotographedPercent': round(fov_x / 360 * 100)},
        'scene': {'Mode': 'one photo', 'Depth': 'Depth Anything V2 Small (Apache-2.0), relative depth scaled to a room',
                  'Field of view (degrees)': round(fov_x, 1) if focal else f'{DEFAULT_FOV} (assumed; the photo records no lens)',
                  'Pixels kept (the rest are object edges)': f'{kept*100:.0f}%', 'Opening view taken from': chosen.name},
        'skippedFiles': skipped, 'photos': photos,
        'splat': {'status': 'ready', 'steps': 0, 'splats': int(len(splats['position'])), 'seconds': round(time.time()-started),
                  'detail': f"room.spz has {len(splats['position']):,} splats, {size_mb:.1f} MB, one per photo pixel on a {grid[0]}x{grid[1]} grid."},
    }
    write('report.json', report, indent=2)
    lines = [f"Built from one photo ({chosen.name}).", '', *[f'- {a}' for a in advice], '',
             *[f'{k}: {v}' for k, v in report['scene'].items()], report['splat']['detail']]
    (output / 'report.txt').write_text('\n'.join(lines) + '\n')
    progress('ready')


if __name__ == '__main__':
    try:
        main()
    except ValueError as error:
        print(error, file=sys.stderr)
        sys.exit(2)
