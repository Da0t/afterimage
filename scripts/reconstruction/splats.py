"""Optional Gaussian splat training with Brush, and SPZ export.

Brush (https://github.com/ArthurBrussee/brush, Apache-2.0) is a free program that
trains on any graphics card, including Apple's. It runs as a separate local process.
"""
import gzip
import os
from pathlib import Path
import platform
import shutil
import struct
import subprocess
import tarfile
import time
import zipfile

import numpy as np

from .matching import cache_dir, download

VERSION = 'v0.3.0'
URL = f'https://github.com/ArthurBrussee/brush/releases/download/{VERSION}/'
BUILDS = {
    ('Darwin', 'arm64'): ('brush-app-aarch64-apple-darwin.tar.xz',
                          '65b2631398c839be3c1d4d7160fe2326389dec87830aac0710985e6690a1048c'),
    ('Linux', 'x86_64'): ('brush-app-x86_64-unknown-linux-gnu.tar.xz',
                          '4f0f9a8785d1951c62df26aae247c02c5bba32b00f40b06df4e1c9b867399e20'),
    ('Windows', 'AMD64'): ('brush-app-x86_64-pc-windows-msvc.zip',
                           'b68e3e9cf052d51bf3ee30776fa5a364de7f2ba13b58443128ff797bb7bcfcd6'),
}
MAX_SPLATS = 200_000  # bounded local GPU memory and small mobile-friendly exports


class SplatsUnavailable(Exception):
    """This computer cannot train splats. The point scene is unaffected."""


def find_brush():
    chosen = os.environ.get('AFTERIMAGE_BRUSH')
    if chosen:
        if not Path(chosen).is_file():
            raise SplatsUnavailable(f'AFTERIMAGE_BRUSH does not point to a file: {chosen}')
        return str(Path(chosen).resolve())
    system = platform.system(), platform.machine()
    if system not in BUILDS:
        raise SplatsUnavailable(f'Brush has no ready-made program for {" ".join(system)}.')
    archive_name, sha256 = BUILDS[system]
    folder = cache_dir() / f'brush-{VERSION}'
    try:
        archive = download(URL + archive_name, sha256, folder / archive_name)
    except (OSError, RuntimeError) as error:
        raise SplatsUnavailable(f'Brush could not be downloaded: {error}') from error
    program = folder / ('brush_app.exe' if system[0] == 'Windows' else 'brush_app')
    if not program.exists():
        opener = zipfile.ZipFile if archive_name.endswith('.zip') else tarfile.open
        with opener(archive) as bundle:
            names = bundle.namelist() if hasattr(bundle, 'namelist') else bundle.getnames()
            member = next(n for n in names if n.rsplit('/', 1)[-1] == program.name)
            source = bundle.open(member) if hasattr(bundle, 'namelist') else bundle.extractfile(member)
            with source, open(program, 'wb') as target:
                shutil.copyfileobj(source, target)
        program.chmod(0o755)
    return str(program)


def train(brush, dataset: Path, output: Path, steps, resolution, minutes, progress):
    """Run Brush and return its newest export. A timeout keeps what was exported."""
    dataset, output = dataset.resolve(), output.resolve()
    output.mkdir()
    command = [brush, str(dataset), '--total-steps', str(steps), '--sh-degree', '0',
               '--max-resolution', str(resolution), '--max-splats', str(MAX_SPLATS),
               '--refine-every', '100', '--growth-select-fraction', '0.2',
               '--growth-stop-iter', str(steps//2), '--eval-every', str(steps+1),
               '--export-every', str(max(1, steps//5)), '--export-path', str(output),
               '--export-name', 'splat_{iter}.ply']
    log, started, reported = output / 'brush.log', time.time(), 0
    with open(log, 'wb') as sink:
        process = subprocess.Popen(command, cwd=output, stdout=sink, stderr=subprocess.STDOUT)
        try:
            while process.poll() is None and time.time()-started < minutes*60:
                time.sleep(1)
                if time.time()-reported > 10:
                    reported = time.time()
                    exports = list(output.glob('splat_*.ply'))
                    latest = max((int(p.stem.split('_')[1]) for p in exports), default=0)
                    progress('training splats', exports=len(exports), steps=latest, totalSteps=steps)
            timed_out = process.poll() is None
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(20)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
    exports = sorted(output.glob('splat_*.ply'), key=lambda f: int(f.stem.split('_')[1]))
    # A stopped run can leave its last file half written.
    for export in reversed(exports):
        try:
            return read_ply(export), int(export.stem.split('_')[1]), timed_out
        except ValueError:
            continue
    tail = log.read_text(errors='replace')[-2000:]
    if 'adapter' in tail.lower() or 'vulkan' in tail.lower():
        raise SplatsUnavailable('Brush found no usable graphics card or driver.')
    if timed_out:
        raise SplatsUnavailable(f'No result within {minutes} minutes. This computer is too slow for '
                                'splat training, or needs a larger --splat-minutes.')
    raise RuntimeError(f'Brush stopped with code {process.returncode}. See {log}')


def read_ply(path: Path):
    """Read the splat fields of a binary PLY into named float arrays."""
    data = path.read_bytes()
    end = data.find(b'end_header\n')
    if end < 0:
        raise ValueError('Incomplete PLY header')
    header = data[:end].decode('ascii').splitlines()
    if 'format binary_little_endian 1.0' not in header:
        raise ValueError('Expected a binary little-endian PLY')
    count = next(int(line.split()[2]) for line in header if line.startswith('element vertex'))
    names = [line.split()[2] for line in header if line.startswith('property float')]
    values = np.frombuffer(data, '<f4', offset=end+11)
    if len(values) < count*len(names):
        raise ValueError('Incomplete PLY data')
    table = values[:count*len(names)].reshape(count, len(names))
    column = {name: table[:, i] for i, name in enumerate(names)}

    def stack(*keys):
        return np.stack([column[k] for k in keys], axis=1).astype(float)

    return {'position': stack('x', 'y', 'z'), 'color': stack('f_dc_0', 'f_dc_1', 'f_dc_2'),
            'opacity': column['opacity'].astype(float),
            'scale': stack('scale_0', 'scale_1', 'scale_2'),
            'rotation': stack('rot_0', 'rot_1', 'rot_2', 'rot_3')}


def clean(splats, xyz):
    """Drop invisible, broken, oversized and far-away splats, judged by measured points."""
    low, high = np.percentile(xyz, [1, 99], axis=0)
    size = (high-low).max()
    margin = .5*size
    position = splats['position']
    keep = (np.all((position > low-margin) & (position < high+margin), axis=1)
            & (splats['opacity'] > np.log(.02/.98)) & (splats['scale'].max(axis=1) < np.log(.35*size)))
    for value in splats.values():
        keep &= np.isfinite(value).reshape(len(value), -1).all(axis=1)
    return {name: value[keep] for name, value in splats.items()}


def write_spz(path: Path, splats):
    """Write SPZ version 2 without view-dependent color. Axes stay x right, y up, z back."""
    n, fraction = len(splats['position']), 12

    def byte(values):
        return np.clip(np.round(values), 0, 255).astype(np.uint8)

    fixed = np.round(splats['position']*(1 << fraction)).astype(np.int64)
    if n == 0 or np.abs(fixed).max() >= 1 << 23:
        raise ValueError('Splats are missing or outside the range SPZ can store')
    fixed = fixed.astype('<i4').view(np.uint8).reshape(n, 3, 4)[:, :, :3]
    q = splats['rotation'] / np.linalg.norm(splats['rotation'], axis=1, keepdims=True)
    q = np.where(q[:, :1] < 0, -q, q)
    body = b''.join(a.tobytes() for a in (
        fixed, byte(255/(1+np.exp(-splats['opacity']))), byte(splats['color']*.15*255 + 127.5),
        byte((splats['scale']+10)*16), byte(q[:, 1:]*127.5 + 127.5)))
    header = struct.pack('<IIIBBBB', 0x5053474E, 2, n, 0, fraction, 0, 0)
    temporary = path.with_name(path.name + '.tmp')
    temporary.write_bytes(gzip.compress(header+body, 9, mtime=0))
    temporary.replace(path)
