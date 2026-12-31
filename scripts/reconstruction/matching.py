"""Find the same spots in different photos.

ALIKED and LightGlue are small open models (BSD-3-Clause and Apache-2.0) that run
on the CPU. They cope with plain walls, dim rooms and large steps between photos far
better than SIFT, which stays as the fallback when the models are unavailable.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import itertools
import os
import ssl
from pathlib import Path
import urllib.request

import certifi
import numpy as np
from PIL import Image

from . import consistency

MODELS = {
    'aliked-n16rot.onnx': '39c423d0a6f03d39ec89d3d1d61853765c2fb6a8b8381376c703e5758778a547',
    'aliked-lightglue.onnx': 'b9a5de7204648b18a8cf5dcac819f9d30de1a5961ef03756803c8b86c2dceb8d',
}
MODEL_URL = 'https://github.com/colmap/colmap/releases/download/3.13.0/'
MIN_MATCHES = 15


def cache_dir():
    return Path(os.environ.get('AFTERIMAGE_CACHE') or Path.home() / '.cache' / 'afterimage')


def download(url: str, sha256: str, target: Path):
    """Fetch a public file once and refuse it if the checksum differs."""
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == sha256:
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    context = ssl.create_default_context()
    # Python.org macOS installs may have no root bundle. Add Mozilla roots while
    # preserving system/custom roots and normal certificate/hostname validation.
    context.load_verify_locations(cafile=certifi.where())
    with urllib.request.urlopen(url, timeout=60, context=context) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != sha256:
        raise RuntimeError(f'Checksum mismatch for {url}')
    partial = target.with_name(target.name + '.part')
    partial.write_bytes(data)
    partial.replace(target)
    return target


def threads():
    return max(1, min(8, (os.cpu_count() or 2) - 1))


class LearnedMatcher:
    name = 'ALIKED + LightGlue'

    def __init__(self, features=1000, min_score=.05):
        import onnxruntime
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = 1  # bound CPU and working memory on smaller machines
        paths = [download(MODEL_URL + name, sha, cache_dir() / name) for name, sha in MODELS.items()]
        self.extractor, self.matcher = (onnxruntime.InferenceSession(
            str(path), options, providers=['CPUExecutionProvider']) for path in paths)
        self.features, self.min_score = features, min_score

    def extract(self, path: Path):
        with Image.open(path) as image:
            original_size = image.size
            image = image.convert('RGB')
            image.thumbnail((1024, 1024))
            pixels = np.asarray(image, np.float32) / 255
        h, w = pixels.shape[:2]
        ph, pw = -(-h//32)*32, -(-w//32)*32
        padded = np.pad(pixels, ((0, ph-h), (0, pw-w), (0, 0)), mode='edge')
        points, descriptors, scores = self.extractor.run(None, {
            'image': padded.transpose(2, 0, 1)[None],
            'max_keypoints': np.array(self.features, np.int64),
            'min_score': np.array(self.min_score, np.float32)})
        # The model uses -1..1 across pixel centers. COLMAP counts from the corner.
        points = (points[0]+1)*np.array([pw-1, ph-1], np.float32)/2 + .5
        keep = (scores[0] >= self.min_score) & (points[:, 0] < w) & (points[:, 1] < h)
        # Keep coordinates in the prepared photo's pixel space for COLMAP/SIFT.
        scale = np.array(original_size, np.float32) / np.array([w, h], np.float32)
        return (points[keep]*scale).astype(np.float32), descriptors[0][keep], original_size

    def match(self, a, b):
        if min(len(a[0]), len(b[0])) < MIN_MATCHES:
            return np.empty((0, 2), np.uint32)
        matches, scores = self.matcher.run(None, {
            'kpts0': a[0][None]-.5, 'kpts1': b[0][None]-.5,
            'desc0': a[1][None], 'desc1': b[1][None],
            'image_size0': np.array([a[2]], np.float32), 'image_size1': np.array([b[2]], np.float32)})
        index = np.where((matches >= 0) & (scores > .1))[0]
        return np.stack([index, matches[index]], axis=1).astype(np.uint32)


def likely_pairs(descriptors, per_photo=14, neighbors=3):
    """Rank pairs by quick descriptor agreement, so LightGlue skips hopeless ones.

    Photos taken one after another are always compared.
    """
    n = len(descriptors)
    if n <= per_photo + 1:
        return list(itertools.combinations(range(n), 2))
    votes = np.zeros((n, n))
    for i, j in itertools.combinations(range(n), 2):
        a, b = descriptors[i], descriptors[j]
        if not len(a) or not len(b):
            continue
        similarity = a@b.T
        forward, back = similarity.argmax(axis=1), similarity.argmax(axis=0)
        mutual = back[forward] == np.arange(len(a))
        votes[i, j] = votes[j, i] = (mutual & (similarity.max(axis=1) > .7)).sum()
    pairs = {(i, j) for i in range(n) for j in range(i+1, min(n, i+1+neighbors))}
    for i in range(n):
        for j in np.argsort(-votes[i])[:per_photo]:
            if votes[i, j] > 0:
                pairs.add((min(i, int(j)), max(i, int(j))))
    return sorted(pairs)


def sift_options():
    import pycolmap
    extraction = pycolmap.FeatureExtractionOptions()
    extraction.num_threads, extraction.use_gpu = threads(), False
    matching = pycolmap.FeatureMatchingOptions()
    matching.num_threads, matching.use_gpu = threads(), False
    return extraction, matching


def set_known_focals(database, photos):
    """Give COLMAP the focal length each photo recorded, by its working name."""
    focal = {photo.working: photo.focal for photo in photos}
    for image in database.read_all_images():
        if focal[image.name]:
            camera = database.read_camera(image.camera_id)
            camera.focal_length = focal[image.name]
            camera.has_prior_focal_length = True
            database.update_camera(camera)


def build_database(path: Path, images: Path, photos, matcher, progress):
    """Fill a COLMAP database with features and verified matches.

    With a learned matcher, its features are joined by SIFT features, which add
    measured points on textured surfaces. Returns the feature count per photo and,
    for the learned matcher, how well each pair of photos supports being one place.
    """
    import pycolmap
    extraction, matching = sift_options()
    mode = pycolmap.CameraMode.PER_FOLDER
    if matcher is None:
        progress('finding details')
        pycolmap.extract_features(path, images, camera_mode=mode, extraction_options=extraction,
                                  device=pycolmap.Device.cpu)
        with pycolmap.Database.open(path) as database:
            set_known_focals(database, photos)
        progress('comparing photos')
        pycolmap.match_exhaustive(path, matching_options=matching, device=pycolmap.Device.cpu)
        with pycolmap.Database.open(path) as database:
            return {i.name: database.num_keypoints_for_image(i.image_id)
                    for i in database.read_all_images()}, {}

    progress('finding details')
    sift_path = path.with_name('sift.db')
    pycolmap.extract_features(sift_path, images, camera_mode=mode, extraction_options=extraction,
                              device=pycolmap.Device.cpu)
    matching.skip_geometric_verification = True
    pycolmap.match_exhaustive(sift_path, matching_options=matching, device=pycolmap.Device.cpu)
    with ThreadPoolExecutor(max_workers=1) as pool:
        features = []
        for index, feature in enumerate(pool.map(
                lambda photo: matcher.extract(images / photo.working), photos), 1):
            features.append(feature)
            progress('finding details', photosDone=index, photosTotal=len(photos))
    pairs = likely_pairs([f[1] for f in features])

    pycolmap.Database.open(path).close()
    pycolmap.import_images(path, images, camera_mode=mode)
    counts = {}
    with pycolmap.Database.open(path) as database, pycolmap.Database.open(sift_path) as sift:
        set_known_focals(database, photos)
        ids = {i.name: i.image_id for i in database.read_all_images()}
        sift_ids = {i.name: i.image_id for i in sift.read_all_images()}
        for photo, (points, _, _) in zip(photos, features):
            extra = sift.read_keypoints(sift_ids[photo.working])[:, :2].astype(np.float32)
            counts[photo.working] = len(points) + len(extra)
            database.write_keypoints(ids[photo.working], np.concatenate([points, extra]))
        learned = {}
        with ThreadPoolExecutor(max_workers=1) as pool:
            results = pool.map(lambda pair: matcher.match(features[pair[0]], features[pair[1]]), pairs)
            for done, (pair, found) in enumerate(zip(pairs, results), 1):
                if done == 1 or done % 10 == 0 or done == len(pairs):
                    progress('comparing photos', pairsDone=done, pairsTotal=len(pairs))
                learned[pair] = found
        used = []
        for i, j in itertools.combinations(range(len(photos)), 2):
            a, b = photos[i].working, photos[j].working
            extra = sift.read_matches(sift_ids[a], sift_ids[b]).astype(np.uint32).reshape(-1, 2)
            extra = extra + np.array([[len(features[i][0]), len(features[j][0])]], np.uint32)
            found = learned.get((i, j), np.empty((0, 2), np.uint32))
            matches = np.concatenate([found, extra]).astype(np.uint32)
            if len(matches) >= MIN_MATCHES:
                database.write_matches(ids[a], ids[b], matches)
                used.append(f'{a} {b}\n')
    listing = path.with_name('pairs.txt')
    listing.write_text(''.join(used))
    if used:
        pycolmap.verify_matches(path, listing)
    sift_path.unlink()

    supports = {}
    by_name = {photo.working: f for photo, f in zip(photos, features)}
    with pycolmap.Database.open(path) as database:
        for a, b, matches in verified_pairs(database):
            # SIFT misses many true matches, so only the learned ones say what is absent.
            fa, fb = by_name[a], by_name[b]
            both = matches[(matches[:, 0] < len(fa[0])) & (matches[:, 1] < len(fb[0]))]
            supports[a, b] = consistency.support(fa[0], fb[0], fa[2], fb[2], both)
    return counts, supports


def verified_pairs(database):
    """Yield (name, name, matches) for each pair that passed the geometry check."""
    import pycolmap
    names = {image.image_id: image.name for image in database.read_all_images()}
    for pair, geometry in zip(*database.read_two_view_geometries()):
        if len(geometry.inlier_matches) >= MIN_MATCHES:
            a, b = pycolmap.pair_id_to_image_pair(pair)
            yield names[a], names[b], geometry.inlier_matches
