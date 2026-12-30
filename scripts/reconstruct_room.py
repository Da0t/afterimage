"""Offline CPU reconstruction. No provider keys, uploads, or paid services.

Usage: .venv-reconstruction/bin/python scripts/reconstruct_room.py INPUT OUTPUT
OUTPUT is a new working directory outside the Git repository.
"""
import argparse
import hashlib
import json
from pathlib import Path
import time
import numpy as np
import pycolmap
from PIL import Image, ImageOps


def reconstruct(input_dir: Path, output: Path):
    photos = sorted(f for f in input_dir.iterdir() if f.suffix.lower() in {'.jpg', '.jpeg', '.png'})
    if not 8 <= len(photos) <= 100:
        raise ValueError('Choose 8 to 100 overlapping photographs of one scene and era.')
    if output.exists():
        raise ValueError('Choose a new output folder to preserve previous runs.')
    output.mkdir(parents=True)
    started = time.time()
    manifest = [{'name': f.name, 'sha256': hashlib.sha256(f.read_bytes()).hexdigest()} for f in photos]
    (output / 'sources.json').write_text(json.dumps(manifest, indent=2))

    def progress(stage, **extra):
        report = {'stage': stage, 'elapsedSeconds': round(time.time()-started, 1), **extra}
        (output / 'progress.json').write_text(json.dumps(report, indent=2))
        print(json.dumps(report), flush=True)

    try:
        images = output / 'images'
        images.mkdir()
        progress('preparing', imageCount=len(photos))
        for i, photo in enumerate(photos):
            with Image.open(photo) as image:
                image = ImageOps.exif_transpose(image).convert('RGB')
                image.thumbnail((1600, 1600))
                image.save(images / f'{i:03d}.jpg', quality=95)
        db = output / 'features.db'
        progress('extracting')
        extraction = pycolmap.FeatureExtractionOptions()
        extraction.max_image_size = 1600
        extraction.num_threads = 2
        extraction.use_gpu = False
        extraction.sift.max_num_features = 8192
        pycolmap.extract_features(db, images, extraction_options=extraction, device=pycolmap.Device.cpu)
        progress('matching')
        matching = pycolmap.FeatureMatchingOptions()
        matching.num_threads = 2
        matching.use_gpu = False
        pycolmap.match_exhaustive(db, matching_options=matching, device=pycolmap.Device.cpu)
        progress('reconstructing')
        options = pycolmap.IncrementalPipelineOptions()
        options.num_threads = 2
        options.ba_use_gpu = False
        options.max_num_models = 3
        options.min_model_size = 3
        options.max_runtime_seconds = 600
        sparse = output / 'sparse'
        sparse.mkdir()
        models = pycolmap.incremental_mapping(db, images, sparse, options=options)
        if not models:
            raise ValueError('No consistent scene found. Capture more overlapping views.')
        model = max(models.values(), key=lambda m: m.num_reg_images())
        points = [point for point in model.points3D.values() if point.error <= 3 and point.track.length() >= 3]
        if len(points) < 100:
            raise ValueError('Too few triangulated points to show a useful draft.')
        xyz = np.array([point.xyz for point in points])
        rgb = np.array([point.color for point in points])
        lower, upper = np.percentile(xyz, [1, 99], axis=0)
        keep = np.all((xyz >= lower) & (xyz <= upper), axis=1)
        xyz, rgb = xyz[keep], rgb[keep]
        center = np.median(xyz, axis=0)
        scale = 8 / max(np.ptp(xyz, axis=0).max(), .01)
        # Arbitrary SfM orientation is preserved; no invented floor or geometry.
        xyz = (xyz-center)*scale
        records = [[*np.round(position, 5).tolist(), *color.tolist()] for position, color in zip(xyz, rgb)]
        scene = {'format': 'afterimage-points-v1', 'title': 'Local photo reconstruction', 'method': 'COLMAP CPU structure from motion', 'registeredImages': model.num_reg_images(), 'inputImages': len(photos), 'points': records, 'limitations': 'Sparse measured points. Not a dense mesh or Gaussian splat. Unseen surfaces are absent.'}
        (output / 'room.room.json').write_text(json.dumps(scene, separators=(',', ':')))
        model.export_PLY(output / 'room.ply')
        progress('ready', registeredImages=model.num_reg_images(), inputImages=len(photos), pointCount=len(records), sceneFile='room.room.json')
    except Exception as error:
        progress('failed', error=str(error))
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    reconstruct(args.input.resolve(), args.output.resolve())
