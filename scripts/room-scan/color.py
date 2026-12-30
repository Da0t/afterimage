"""Step 1: sample points on the scan mesh and color them from the photos.

Run beside raw/ (see README.md): python color.py 1500000
"""

import sys
import time
import warnings

import cv2
import numpy as np
from concurrent.futures import ThreadPoolExecutor

t0 = time.time()
b = open("raw/lounge.ply", "rb").read()
e = b.find(b"end_header\n") + 11
nv, nf = 1616849, 3150436
V = np.frombuffer(b, "<f4", nv * 3, e).reshape(-1, 3).astype(np.float32)
F = np.frombuffer(b, np.dtype([("n", "u1"), ("i", "<i4", 3)]), nf, e + nv * 12)
assert (F["n"] == 3).all()
F = F["i"]
a, c, d = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
N = np.cross(c - a, d - a)
A = np.linalg.norm(N, axis=1)
print("area", A.sum() / 2, V.min(0), V.max(0))
n = int(sys.argv[1])
rng = np.random.default_rng(1)
# stratified by area
cum = np.cumsum(A)
u = (np.arange(n) + rng.random(n)) / n * cum[-1]
f = np.searchsorted(cum, u).clip(0, nf - 1)
r1, r2 = np.sqrt(rng.random(n)), rng.random(n)
P = (
    (1 - r1)[:, None] * a[f]
    + (r1 * (1 - r2))[:, None] * c[f]
    + (r1 * r2)[:, None] * d[f]
)
Nn = N[f] / np.maximum(A[f], 1e-9)[:, None]
L = open("raw/lounge_trajectory.log").read().split()
T = np.array(L, float).reshape(-1, 19)[:, 3:].reshape(-1, 4, 4)
print(len(T))


def sharp(i):
    g = cv2.imread(f"raw/color/{i+1:06d}.png", 0)
    return cv2.Laplacian(g, cv2.CV_64F).var()


with ThreadPoolExecutor(4) as ex:
    S = np.array(list(ex.map(sharp, range(0, 3000, 2))))
step = 6
keys = [2 * (k + int(np.argmax(S[k : k + step]))) for k in range(0, 1500, step)]
print("keys", len(keys), time.time() - t0)
K = 6
W = np.zeros((n, K), np.float32)
C = np.zeros((n, K, 3), np.float32)
for i in keys:
    M = np.linalg.inv(T[i])
    q = P @ M[:3, :3].T + M[:3, 3]
    z = q[:, 2]
    x = q[:, 0] / z * 525 + 319.5
    y = q[:, 1] / z * 525 + 239.5
    ok = np.where((z > 0.3) & (z < 4.5) & (x > 6) & (x < 633) & (y > 6) & (y < 473))[0]
    D = cv2.imread(f"raw/depth/{i+1:06d}.png", -1).astype(np.float32) / 1000
    D = np.where(D == 0, 99, D)
    xi, yi = x[ok], y[ok]
    dz = D[yi.round().astype(int), xi.round().astype(int)]
    k2 = np.abs(dz - z[ok]) < 0.02 + 0.01 * z[ok] ** 2
    ok = ok[k2]
    xi = xi[k2]
    yi = yi[k2]
    v = T[i][:3, 3] - P[ok]
    v /= np.linalg.norm(v, axis=1)[:, None]
    cs = np.abs((v * Nn[ok]).sum(1))
    w = (cs + 0.05) / z[ok] ** 2
    im = cv2.imread(f"raw/color/{i+1:06d}.png")[:, :, ::-1].astype(np.float32)
    x0 = np.floor(xi).astype(int)
    y0 = np.floor(yi).astype(int)
    fx = (xi - x0)[:, None]
    fy = (yi - y0)[:, None]
    col = (im[y0, x0] * (1 - fx) + im[y0, x0 + 1] * fx) * (1 - fy) + (
        im[y0 + 1, x0] * (1 - fx) + im[y0 + 1, x0 + 1] * fx
    ) * fy
    m = W[ok].argmin(1)
    r = w > W[ok, m]
    o = ok[r]
    W[o, m[r]] = w[r]
    C[o, m[r]] = col[r]
seen = (W > 0).sum(1)
print("seen", (seen > 0).mean(), time.time() - t0)
med = np.zeros((n, 3), np.float32)
Cn = np.where(W[..., None] > 0, C, np.nan)
warnings.simplefilter("ignore")
med = np.nanmedian(Cn, axis=1)
dist = np.abs(C - med[:, None]).sum(2)
w = np.where(W > 0, W * np.exp(-dist / 40), 0)
col = (C * w[..., None]).sum(1) / np.maximum(w.sum(1), 1e-9)[:, None]
np.savez(
    "pts.npz",
    P=P.astype(np.float32),
    N=Nn.astype(np.float32),
    C=col.astype(np.float32),
    seen=seen,
    T=T[keys],
)
print(time.time() - t0)
