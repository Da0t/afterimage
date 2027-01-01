"""Supervise one app-initiated local build. No provider keys or shell commands."""
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

# Fewer photos than this cannot be matched into a room, so one photo stands in 3D instead.
SINGLE_BELOW = 8

PRESETS = {
    'preview': (1000, 800, 6),
    'balanced': (7000, 1000, 15),
    'detail': (12000, 1200, 20),
}


def stop_tree(process):
    """Stop only the process group started for this build, including Brush."""
    if process.poll() is not None:
        return
    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        pass
    try:
        process.wait(10)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.wait()


def supervise(folder):
    folder = folder.resolve()
    meta = json.loads((folder / 'job.json').read_text())
    steps, resolution, minutes = PRESETS[meta['quality']]
    started = time.time()

    def status(state, message=None):
        target = folder / 'worker.json'
        temp = folder / 'worker.tmp'
        temp.write_text(json.dumps({'status': state, 'message': message,
                                    'heartbeat': time.time(), 'pid': os.getpid()}))
        temp.chmod(0o600)
        temp.replace(target)

    if meta.get('mode') == 'refine':
        command = [sys.executable, str(Path(__file__).with_name('refine_room.py')),
                   str(folder / 'result'), '--steps', str(steps),
                   '--resolution', str(resolution), '--minutes', str(minutes)]
    elif len(meta['files']) < SINGLE_BELOW:
        command = [sys.executable, str(Path(__file__).with_name('photo_to_room.py')),
                   str(folder / 'photos'), str(folder / 'result')]
    else:
        command = [sys.executable, str(Path(__file__).with_name('reconstruct_room.py')),
                   str(folder / 'photos'), str(folder / 'result'), '--splats',
                   '--splat-steps', str(steps), '--splat-resolution', str(resolution),
                   '--splat-minutes', str(minutes)]
    status('running')
    process = None
    try:
        with open(folder / 'build.log', 'wb') as log:
            process = subprocess.Popen(command, stdout=log, stderr=subprocess.STDOUT,
                                       start_new_session=True, cwd=folder)
            stopped = None
            while process.poll() is None:
                if (folder / 'cancel').exists():
                    stopped = 'cancelled'
                    break
                if time.time() - started > 45 * 60:
                    stopped = 'failed'
                    break
                status('running')
                time.sleep(1)
            if stopped:
                stop_tree(process)
                status(stopped, 'Build cancelled.' if stopped == 'cancelled'
                       else 'This build reached its time limit. Try a smaller set or preview quality.')
            elif process.returncode == 0 and (folder / 'result/room.room.json').exists():
                status('ready')
            else:
                status('failed', 'These photos could not be reconstructed. Check the report for overlap and detail, then try again.')
    except Exception:
        if process and process.poll() is None:
            stop_tree(process)
        status('failed', 'The local builder stopped unexpectedly. Your uploaded photos are preserved.')


if __name__ == '__main__':
    supervise(Path(sys.argv[1]))
