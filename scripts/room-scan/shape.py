"""Step 2: level, thin, fade and light the points from color.py, then write splats.

Run beside pts.npz: python shape.py 0.0075 lounge.spz 0.013
The numbers are the point spacing, in meters, on detailed and on plain surfaces.
"""

import gzip
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_closing, distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree


def write_spz(path: Path, splats):
    """Write SPZ version 2 without view-dependent color. Axes stay x right, y up, z back."""
    n, fraction = len(splats["position"]), 12

    def byte(values):
        return np.clip(np.round(values), 0, 255).astype(np.uint8)

    fixed = np.round(splats["position"] * (1 << fraction)).astype(np.int64)
    if n == 0 or np.abs(fixed).max() >= 1 << 23:
        raise ValueError("Splats are missing or outside the range SPZ can store")
    fixed = fixed.astype("<i4").view(np.uint8).reshape(n, 3, 4)[:, :, :3]
    q = splats["rotation"] / np.linalg.norm(splats["rotation"], axis=1, keepdims=True)
    q = np.where(q[:, :1] < 0, -q, q)
    body = b"".join(
        a.tobytes()
        for a in (
            fixed,
            byte(255 / (1 + np.exp(-splats["opacity"]))),
            byte(splats["color"] * 0.15 * 255 + 127.5),
            byte((splats["scale"] + 10) * 16),
            byte(q[:, 1:] * 127.5 + 127.5),
        )
    )
    header = struct.pack("<IIIBBBB", 0x5053474E, 2, n, 0, fraction, 0, 0)
    path.write_bytes(gzip.compress(header + body, 9, mtime=0))


rng = np.random.default_rng(2)
z = np.load("pts.npz")
P, N, C, s = z["P"].astype(float), z["N"].astype(float), z["C"] / 255.0, z["seen"]
ok = s > 0
P, N, C = P[ok], N[ok], C[ok]
R0 = np.diag([1.0, -1, -1])
P = P @ R0
N = N @ R0
# level on the floor
fl = (P[:, 1] < np.percentile(P[:, 1], 12)) & (np.abs(N[:, 1]) > 0.95)
A = np.c_[P[fl][:, 0], P[fl][:, 2], np.ones(fl.sum())]
for _ in range(5):
    k, *_ = np.linalg.lstsq(A, P[fl][:, 1], rcond=None)
    r = np.abs(A @ k - P[fl][:, 1])
    g = r < 0.03
    A = A[g]
    idx = np.where(fl)[0][g]
    fl = np.zeros(len(P), bool)
    fl[idx] = 1
up = np.array([-k[0], 1, -k[1]])
up /= np.linalg.norm(up)
x = np.cross(up, [0, 0, 1.0])
x /= np.linalg.norm(x)
R = np.stack([x, up, np.cross(x, up)])
P = P @ R.T
N = N @ R.T
P[:, 1] -= np.median(P[fl][:, 1])
print("tilt deg", np.degrees(np.arccos(up[1])))
# square to the back wall
w = (
    (P[:, 1] > 0.3)
    & (P[:, 1] < 1.2)
    & (np.abs(N[:, 2]) > 0.97)
    & (P[:, 2] < np.percentile(P[:, 2], 8))
)
k = np.polyfit(P[w][:, 0], P[w][:, 2], 1)
t = np.arctan(k[0])
Y = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])
P = P @ Y.T
N = N @ Y.T
print("yaw", np.degrees(t))
P[:, 0] -= (np.percentile(P[:, 0], 0.5) + np.percentile(P[:, 0], 99.5)) / 2
P[:, 2] -= np.median(P[w][:, 2])
P[:, 2] -= 1.7
print("bounds", np.percentile(P, [0.2, 99.8], axis=0))
# drop strays
tr = cKDTree(P)
dd, ii = tr.query(P, k=9, workers=-1)
keep = dd[:, 8] < 0.03
det = C[ii].std(1).sum(1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def edge(m, a, b, h=0.02, ext=0):
    # distance from the unfinished edge of a flat surface, in metres
    u, v = P[m][:, a], P[m][:, b]
    pad = 40
    iu = ((u - u.min()) / h).astype(int) + pad
    iv = ((v - v.min()) / h).astype(int) + pad
    g = np.zeros((iu.max() + pad + 1, iv.max() + pad + 1), bool)
    g[iu, iv] = 1
    g = binary_closing(g, iterations=22)
    # do not fade where two surfaces meet
    if ext:
        k = np.argmax(g, axis=1)
        g[np.arange(g.shape[1])[None, :] < k[:, None]] = 1
        g[~g[:, -pad - 5 :].any(1) & (k == 0)] = 0
    return gaussian_filter(distance_transform_edt(g) * h, 3)[iu, iv]


flat = np.abs(N) > 0.9
floor = P[:, 1] < 0.04
back = (P[:, 2] < -1.6) & (P[:, 1] > 0.04)
left = (P[:, 0] < -2.42) & flat[:, 0] & ~back
right = (P[:, 0] > 2.4) & flat[:, 0] & ~back
f = np.ones(len(P))
f[floor] = ss(0, 0.75, edge(floor, 0, 2, ext=1))
f[back] = ss(0.0, 0.30, edge(back, 0, 1, ext=1))
f[left] = ss(0, 0.45, edge(left, 2, 1, ext=1))
f[right] = ss(0, 0.45, edge(right, 2, 1, ext=1))
f *= 1 - ss(1.55, 2.15, P[:, 1]) * 0.9
wall = back | left | right
stray = (
    (np.abs(P[:, 0]) > 2.42)
    & ~(left | right)
    & ((P[:, 1] < 1.45) | (np.abs(P[:, 0]) > 2.62))
    | (P[:, 2] < -1.86)
    | (
        (np.abs(P[:, 0]) > 2.36)
        & (P[:, 2] > -0.55)
        & ~floor
        & ~flat[:, 0]
        & (P[:, 1] < 1.4)
        & (P[:, 2] > 0.2)
    )
)
stray |= (
    (np.abs(P[:, 0]) > 2.5) & ~flat[:, 0] & ((P[:, 2] > -0.9) | (P[:, 1] > 1.9))
    | (P[:, 0] < -2.75)
    | (P[:, 0] > 2.72)
    | (~floor & (P[:, 0] > 2.2) & (P[:, 2] > -0.75))
)
use = keep & (f > 0.03) & ~stray
det = det[ii].mean(1)
P, N, C, f, wall, floor, det = [v[use] for v in (P, N, C, f, wall, floor, det)]
fine = (det > np.where(wall | floor, 0.16, 0.10)) | ~(wall | floor) & (det > 0.07)
h = np.where(fine, float(sys.argv[1]), float(sys.argv[3]))
key = np.floor(P / h[:, None] + 0.37).astype(np.int64) + 4096
code = ((key[:, 0] * 8192 + key[:, 1]) * 8192 + key[:, 2]) * 2 + fine
_, inv, cnt = np.unique(code, return_inverse=True, return_counts=True)
av = (
    lambda v: np.stack([np.bincount(inv, v[:, k]) for k in range(v.shape[1])], 1)
    / cnt[:, None]
)
first = np.zeros(len(cnt), int)
first[inv] = np.arange(len(P))
ref = N[first][inv]
N = N * np.sign((N * ref).sum(1))[:, None]
P, N, C = av(P), av(N), av(C)
f = av(f[:, None])[:, 0]
wall = wall[first]
floor = floor[first]
n1 = np.linalg.norm(N, axis=1)
N[n1 < 0.2] = ref[first][n1 < 0.2]
N /= np.linalg.norm(N, axis=1)[:, None]
dd, _ = cKDTree(P).query(P, k=8, workers=-1)
size = np.clip(dd[:, 6] * 0.52, 0.0035, 0.035)
# the edge lets go of its points
loose = (1 - f) ** 2 * (rng.random(len(P)) ** 3)
P = (
    P
    + N * (loose * 0.25)[:, None] * np.sign(rng.normal(size=len(P)))[:, None]
    + rng.normal(size=P.shape) * (loose * 0.05)[:, None]
)
lum = C.mean(1, keepdims=True)
sat = np.where(wall, 0.95, np.where(floor, 0.6, 1.08))[:, None]
C = np.clip(lum + (C - lum) * sat, 0, 1) * np.array([1.04, 0.975, 0.95])
gain = np.where(wall, 0.82, np.where(floor, 1.0, 1.16))
lamp = np.exp(-(((P[:, 0] - 0.1) / 2.6) ** 2 + ((P[:, 2] + 0.4) / 2.2) ** 2) * 0.55)
gain = gain * (0.44 + 0.70 * lamp) * f**1.1
bg = np.array([11, 11, 12]) / 255.0
C = C**1.04 * gain[:, None]
C = np.where(C > 0.6, 0.6 + 0.36 * np.tanh((C - 0.6) / 0.36), C)
C = np.clip(bg * (1 - f[:, None]) + C, 0, 1)
# rotation from +z to the normal
n = N / np.linalg.norm(N, axis=1)[:, None]
q = np.c_[1 + n[:, 2], -n[:, 1], n[:, 0], np.zeros(len(n))]
bad = q[:, 0] < 1e-4
q[bad] = [0, 1, 0, 0]
q /= np.linalg.norm(q, axis=1)[:, None]
al = np.clip(0.25 + 0.73 * f, 0, 0.98)
o = np.argsort(
    (np.floor(P[:, 0] * 4) * 64 + np.floor(P[:, 1] * 4)) * 64 + np.floor(P[:, 2] * 4)
)
S = {
    "position": P,
    "color": (C - 0.5) / 0.28209479,
    "opacity": np.log(al / (1 - al)),
    "scale": np.log(np.c_[size, size, size * 0.2]),
    "rotation": q,
}
S = {k: v[o] for k, v in S.items()}
write_spz(Path(sys.argv[2]), S)
print(len(P), Path(sys.argv[2]).stat().st_size / 1e6)
