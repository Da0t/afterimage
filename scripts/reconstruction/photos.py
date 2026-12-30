"""Read a photo folder and make upright, metadata-free working copies."""
from dataclasses import dataclass
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

register_heif_opener()

PHOTO_TYPES = {'.jpg', '.jpeg', '.png', '.heic', '.heif'}
MIN_PHOTOS, MAX_PHOTOS = 8, 100
WORKING_SIZE = 1600


@dataclass
class Photo:
    source: str  # original file name, used in the private report only
    sha256: str
    working: str  # path below images/, such as "camera0/003.jpg"
    width: int
    height: int
    focal: float | None  # pixels in the working copy, when the photo records it
    sharpness: float


def find_photos(folder: Path):
    """Return usable photo paths and the names of files that are not photos."""
    files = sorted(f for f in folder.iterdir() if f.is_file() and not f.name.startswith('.'))
    photos = [f for f in files if f.suffix.lower() in PHOTO_TYPES]
    skipped = [f.name for f in files if f.suffix.lower() not in PHOTO_TYPES]
    if not MIN_PHOTOS <= len(photos) <= MAX_PHOTOS:
        raise ValueError(
            f'Found {len(photos)} photos. Choose {MIN_PHOTOS} to {MAX_PHOTOS} '
            'overlapping photographs of one scene and era.')
    return photos, skipped


def focal_in_pixels(exif, long_side: int):
    """Convert the 35 mm equivalent focal length to pixels, if it is recorded."""
    equivalent = exif.get_ifd(0x8769).get(0xA405)
    try:
        equivalent = float(equivalent)
    except (TypeError, ValueError):
        return None
    # The 35 mm frame is 36 mm wide. Values outside this range are not real lenses.
    return equivalent / 36 * long_side if 8 <= equivalent <= 800 else None


def sharpness(image: Image.Image):
    """Variance of the Laplacian at a fixed size. Low means blurry or featureless."""
    small = image.convert('L')
    small.thumbnail((640, 640))
    a = np.asarray(small, float)
    lap = 4*a[1:-1, 1:-1] - a[:-2, 1:-1] - a[2:, 1:-1] - a[1:-1, :-2] - a[1:-1, 2:]
    return float(lap.var())


def prepare(paths, images: Path):
    """Write working copies. Photos that share a lens and size share a folder.

    COLMAP then solves one camera per folder instead of guessing one per photo.
    Copies carry no EXIF, so location data does not spread into the output.
    """
    cameras, photos = {}, []
    for i, path in enumerate(paths):
        try:
            with Image.open(path) as original:
                exif = original.getexif()
                image = ImageOps.exif_transpose(original).convert('RGB')
        except OSError as error:
            raise ValueError(f'Could not read {path.name}: {error}') from error
        image.thumbnail((WORKING_SIZE, WORKING_SIZE))
        focal = focal_in_pixels(exif, max(image.size))
        key = (image.size, round(focal) if focal else None)
        camera = cameras.setdefault(key, f'camera{len(cameras)}')
        name = f'{camera}/{i:03d}.jpg'
        (images / camera).mkdir(parents=True, exist_ok=True)
        image.save(images / name, quality=95)
        photos.append(Photo(path.name, hashlib.sha256(path.read_bytes()).hexdigest(), name,
                            *image.size, focal, round(sharpness(image), 1)))
    return photos
