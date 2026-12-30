"""Find which way is up, line walls up with the axes and pick an opening view.

Uses only the photographs: people hold cameras level, and rooms have flat floors,
tables and walls. The result is y-up and right-handed, as three.js expects.
"""
import numpy as np

EXTENT = 8  # longest side of the room in viewer units
MAX_TILT = 12  # degrees the walls and floor may correct the camera estimate


def unit(v):
    return v / np.linalg.norm(v)


def rotation_about(axis, angle):
    x, y, z = unit(np.asarray(axis, float))
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle)*k + (1-np.cos(angle))*k@k


def up_from_cameras(cam_to_world):
    """Estimate up from camera roll. Inputs are 3x3 rotations, x right and y down.

    A level camera has a horizontal x axis however far it is pitched up or down.
    Photos that disagree with the majority, such as sideways ones, are left out.
    A weak pull towards the tops of the photos settles the case where all of them
    face the same way.
    """
    right = np.array([r[:, 0] for r in cam_to_world])
    top = -np.array([r[:, 1] for r in cam_to_world])

    def agree(up):
        return (np.abs(right@up) < np.sin(np.radians(20))) & (top@up > np.cos(np.radians(70)))

    up = max(top, key=lambda t: (agree(t).sum(), (top[agree(t)]@t).sum()))
    for _ in range(10):
        chosen = agree(up)
        if not chosen.any():
            break
        r, t = right[chosen], top[chosen]
        w = 1 / np.maximum(np.abs(r@up), .03)
        w = (w/w.sum())[:, None]
        _, vectors = np.linalg.eigh((r*w).T@r - .05*(t*w).T@t)
        up = vectors[:, 0] * (1 if vectors[:, 0]@t.sum(axis=0) > 0 else -1)
    spread = float(np.degrees(np.median(np.arcsin(np.clip(np.abs(right@up), 0, 1)))))
    return up, spread


def flatness(values, bin_width):
    """High when many points share a coordinate, as they do on a flat surface."""
    counts = np.bincount(((values - values.min())/bin_width).astype(int)).astype(float)
    smooth = np.convolve(counts, [.25, .5, .25])
    return float((smooth**2).sum()) / len(values)**2


def frame_from_up(up):
    helper = np.eye(3)[np.argmin(np.abs(up))]
    x = unit(np.cross(helper, up))
    return np.array([x, up, np.cross(x, up)])


def align_room(xyz, up):
    """Return a rotation (rows are the new axes) with y up and walls on x and z."""
    centered = xyz - np.median(xyz, axis=0)
    spread = np.percentile(np.abs(centered), 95)
    centered = centered[np.all(np.abs(centered) < 2*spread, axis=1)]
    if len(centered) > 20000:
        centered = centered[np.random.default_rng(0).choice(len(centered), 20000, False)]
    width = 2*spread/80

    def score(r):
        p = centered@r.T
        return 1.5*flatness(p[:, 1], width) + flatness(p[:, 0], width) + flatness(p[:, 2], width)

    base = frame_from_up(up)
    best = max((rotation_about([0, 1, 0], np.radians(a))@base for a in range(0, 90, 2)), key=score)
    best_score = score(best)
    for step in (4, 2, 1, .5, .25):
        improved = True
        while improved:
            improved = False
            for axis in np.eye(3):
                for sign in (-1, 1):
                    trial = rotation_about(axis, np.radians(sign*step))@best
                    if trial[1]@up < np.cos(np.radians(MAX_TILT)):
                        continue
                    value = score(trial)
                    if value > best_score*1.002:
                        best, best_score, improved = trial, value, True
    return best


def upright_transform(xyz, cam_to_world):
    """Scale, rotation and translation from reconstruction to viewer space.

    Height zero is the lowest solid group of measured points, not a detected floor.
    """
    up, spread = up_from_cameras(cam_to_world)
    r = align_room(xyz, up)
    # Of the four ways to face the walls, use the one where the viewer's default
    # position, a high corner at +x +z, looks the same way the photographer did.
    forward = np.mean([c[:, 2] for c in cam_to_world], axis=0)
    r = max((rotation_about([0, 1, 0], q*np.pi/2)@r for q in range(4)),
            key=lambda q: -(q@forward)[0] - (q@forward)[2])
    p = xyz@r.T
    low, high = np.percentile(p, [1, 99], axis=0)
    scale = EXTENT / max((high-low).max(), 1e-6)
    origin = np.array([(low[0]+high[0])/2, low[1], (low[2]+high[2])/2])
    tilt = float(np.degrees(np.arccos(np.clip(r[1]@up, -1, 1))))
    return scale, r, -scale*origin, {
        'cameraRollDegrees': round(spread, 1), 'surfaceCorrectionDegrees': round(tilt, 1)}


def keep_mask(xyz):
    """Drop stray points far outside the room without shaving the floor or walls."""
    low, high = np.percentile(xyz, [1, 99], axis=0)
    margin = (high-low)*.15
    return np.all((xyz >= low-margin) & (xyz <= high+margin), axis=1)


def start_view(xyz, cameras):
    """Choose the real photo position that shows the most of the room.

    cameras: list of (index, center, cam_to_world, tan_half_width, tan_half_height).
    """
    best = None
    for index, center, r, tx, ty in cameras:
        local = (xyz-center)@r
        z = local[:, 2]
        seen = (z > .05) & (np.abs(local[:, 0]) < z*tx) & (np.abs(local[:, 1]) < z*ty)
        if not seen.any():
            continue
        value = seen.mean()*(1-abs(r[1, 2]))
        if best is None or value > best[0]:
            best = value, index, center, center + r[:, 2]*np.median(z[seen])
    if best is None:
        return None
    return {'camera': np.round(best[2], 4).tolist(), 'target': np.round(best[3], 4).tolist()}, best[1]
