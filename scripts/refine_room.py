"""Refine an app-managed measured room without reuploading or rematching photos."""
import argparse
import json
from pathlib import Path
import time
import pycolmap
from reconstruct_room import make_splats, measured_points
from reconstruction.report import as_text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('result', type=Path)
    parser.add_argument('--steps', type=int, required=True)
    parser.add_argument('--resolution', type=int, required=True)
    parser.add_argument('--minutes', type=float, required=True)
    args = parser.parse_args()
    folder = args.result.resolve()
    started = time.time()

    def write(name, data):
        tmp = folder / (name + '.tmp')
        tmp.write_text(json.dumps(data, indent=2))
        tmp.replace(folder / name)

    def progress(stage, **extra):
        data = {'stage': stage, 'elapsedSeconds': round(time.time() - started, 1), **extra}
        write('progress.json', data)
        print(json.dumps(data), flush=True)

    pycolmap.logging.minloglevel = pycolmap.logging.Level.ERROR.value
    model = pycolmap.Reconstruction(folder / 'sparse-upright')
    points, _ = measured_points(model)
    report = json.loads((folder / 'report.json').read_text())
    report['splat'] = make_splats(model, folder / 'images', folder, points, args.steps,
                                args.resolution, args.minutes, progress)
    write('report.json', report)
    (folder / 'report.txt').write_text(as_text(report))
    progress('ready', splat=report['splat']['status'])


if __name__ == '__main__':
    main()
