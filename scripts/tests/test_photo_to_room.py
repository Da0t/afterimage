"""One photo becomes splats at estimated depth, with object edges left as gaps."""
from pathlib import Path
import sys
import unittest

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from photo_to_room import FAR, NEAR, photo_splats, to_metres  # noqa: E402


class PhotoToRoomTests(unittest.TestCase):
    def test_closer_disparity_maps_to_nearer_metres_within_the_room(self):
        depth = to_metres(np.linspace(0, 1, 100, dtype=np.float32).reshape(10, 10))
        self.assertAlmostEqual(float(depth.min()), NEAR, places=3)
        self.assertAlmostEqual(float(depth.max()), FAR, places=3)
        self.assertGreater(depth[0, 0], depth[-1, -1])

    def test_splats_sit_in_front_of_the_camera_and_edges_are_dropped(self):
        image = Image.new('RGB', (120, 80), (200, 100, 50))
        depth = np.full((80, 120), 3.0, np.float32)
        depth[:, 60:] = 1.0  # a near object on the right half
        splats, grid, kept = photo_splats(image, depth, 60)
        self.assertTrue((splats['position'][:, 2] < 0).all())
        self.assertLess(kept, 1.0)
        self.assertEqual(len(splats['position']), len(splats['color']))
        rgb = splats['color'] * 0.28209479177387814 + .5
        np.testing.assert_allclose(rgb[0], [200/255, 100/255, 50/255], atol=.01)


if __name__ == '__main__':
    unittest.main()
