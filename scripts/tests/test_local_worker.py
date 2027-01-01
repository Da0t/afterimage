"""Local build cancellation kills the spawned group, never an unrelated process."""
from pathlib import Path
import os
import subprocess
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from local_build_worker import stop_tree


@unittest.skipUnless(hasattr(os, 'killpg'), 'Local builder currently supports Mac/Linux')
class WorkerTests(unittest.TestCase):
    def test_stops_its_own_process_group_and_accepts_an_already_finished_child(self):
        child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'],
                                 start_new_session=True)
        self.addCleanup(lambda: child.kill() if child.poll() is None else None)
        stop_tree(child)
        self.assertIsNotNone(child.poll())
        stop_tree(child)
