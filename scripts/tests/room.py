"""A made-up textured room, photographed by a ray caster, for tests only."""
import numpy as np
from PIL import Image

SIZE = np.array([5., 2.6, 4.])  # metres; y is height above the floor


def look(center, target, roll=0.):
    """Camera-to-world rotation with x right, y down, z forward."""
    z = np.asarray(target, float) - center
    z /= np.linalg.norm(z)
    x = np.cross(z, [0, 1, 0])
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    c, s = np.cos(roll), np.sin(roll)
    return np.stack([c*x + s*y, -s*x + c*y, z], axis=1)


def views(count, rng):
    """Positions on an arc through the room, looking across it, held almost level."""
    result = []
    for k in range(count):
        t = k/(count-1)
        center = np.array([.8 + 3.2*t, 1.5 + .1*np.sin(5*t), .7 + .4*np.sin(np.pi*t)])
        target = [2.2 + .8*t, .9, 4.]
        result.append((center, look(center, target, rng.normal(0, .02))))
    return result


def photograph(center, rotation, textures, width=640, height=480, focal=420):
    u, v = np.meshgrid(np.arange(width)+.5, np.arange(height)+.5)
    rays = np.stack([(u-width/2)/focal, (v-height/2)/focal, np.ones_like(u)], -1)@rotation.T
    with np.errstate(divide='ignore'):
        t = np.where(rays > 0, (SIZE-center)/rays, -center/rays)
    axis = t.argmin(-1)
    hit = center + rays*t.min(-1)[..., None]
    image = np.zeros((height, width, 3), np.uint8)
    for a in range(3):
        for side in range(2):
            mask = (axis == a) & ((np.take_along_axis(rays, axis[..., None], -1)[..., 0] > 0) == side)
            p, q = (hit[mask][:, k] for k in range(3) if k != a)
            texture = textures[2*a+side]
            image[mask] = texture[(p*120).astype(int).clip(0, 719), (q*120).astype(int).clip(0, 719)]
    return Image.fromarray(image)


def make_textures(rng):
    """Blotches at several sizes, so there is something to match near and far."""
    result = []
    for _ in range(6):
        total = np.zeros((720, 720, 3))
        for cell in (4, 12, 40):
            n = 720//cell
            total += np.kron(rng.uniform(0, 85, (n, n, 3)), np.ones((cell, cell, 1)))
        result.append(total.astype(np.uint8))
    return result


def write_photos(folder, count=12, seed=3):
    rng = np.random.default_rng(seed)
    textures = make_textures(rng)
    cameras = views(count, rng)
    for i, (center, rotation) in enumerate(cameras):
        photograph(center, rotation, textures).save(folder / f'room-{i:02d}.jpg', quality=92)
    return cameras
