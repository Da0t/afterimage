"""Run: .venv-reconstruction/bin/python -m unittest discover scripts/tests

Offline. Uses a made-up room and a stand-in for Brush, never private photos.
"""
import gzip
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest import mock

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]

import reconstruct_room  # noqa: E402
from reconstruction import consistency, matching, orient, photos, report, splats  # noqa: E402
import room  # noqa: E402

reconstruct_room.pycolmap.logging.minloglevel = reconstruct_room.pycolmap.logging.Level.ERROR.value


class TempFolder(unittest.TestCase):
    def setUp(self):
        holder = tempfile.TemporaryDirectory()
        self.addCleanup(holder.cleanup)
        self.tmp = Path(holder.name)


class PhotoTests(TempFolder):
    def photo(self, name, size=(400, 300), orientation=None, focal35=None, gps=False):
        image = Image.new('RGB', size, 'gray')
        exif = Image.Exif()
        if orientation:
            exif[0x0112] = orientation
        if focal35:
            exif.get_ifd(0x8769)[0xA405] = focal35
        if gps:
            exif.get_ifd(0x8825)[1] = 'N'
        image.save(self.tmp / name, exif=exif)
        return self.tmp / name

    def test_counts_photos_and_names_other_files(self):
        for i in range(8):
            self.photo(f'{i}.jpg')
        (self.tmp / 'clip.mov').write_bytes(b'x')
        (self.tmp / '.DS_Store').write_bytes(b'x')
        found, skipped = photos.find_photos(self.tmp)
        self.assertEqual(len(found), 8)
        self.assertEqual(skipped, ['clip.mov'])
        (self.tmp / '0.jpg').unlink()
        with self.assertRaisesRegex(ValueError, 'Found 7 photos'):
            photos.find_photos(self.tmp)

    def test_turns_photos_upright_and_removes_location(self):
        path = self.photo('a.jpg', orientation=6, focal35=27, gps=True)
        out = self.tmp / 'images'
        photo = photos.prepare([path], out)[0]
        self.assertEqual((photo.width, photo.height), (300, 400))
        self.assertAlmostEqual(photo.focal, 27/36*400)
        with Image.open(out / photo.working) as copy:
            self.assertEqual(copy.size, (300, 400))
            self.assertEqual(len(copy.getexif()), 0)

    def test_groups_photos_by_lens_and_size(self):
        paths = [self.photo('a.jpg', focal35=27), self.photo('b.jpg', focal35=27),
                 self.photo('c.jpg', focal35=13), self.photo('d.jpg', size=(300, 400), focal35=27)]
        folders = [p.working.split('/')[0] for p in photos.prepare(paths, self.tmp / 'images')]
        self.assertEqual(folders, ['camera0', 'camera0', 'camera1', 'camera2'])

    def test_reads_iphone_heic(self):
        path = self.photo('a.heic')
        self.assertEqual(photos.prepare([path], self.tmp / 'images')[0].width, 400)

    def test_names_an_unreadable_photo(self):
        (self.tmp / 'bad.jpg').write_bytes(b'not a photo')
        with self.assertRaisesRegex(ValueError, 'bad.jpg'):
            photos.prepare([self.tmp / 'bad.jpg'], self.tmp / 'images')


class OrientationTests(unittest.TestCase):
    def setUp(self):
        self.rng = np.random.default_rng(5)
        q, _ = np.linalg.qr(self.rng.normal(size=(3, 3)))
        self.turn = q*np.sign(np.linalg.det(q))  # an arbitrary reconstruction frame

    def points(self, n=3000):
        p = self.rng.uniform(0, 1, (n, 3))*room.SIZE
        face = self.rng.integers(0, 5, n)
        p[face < 2, 1] = 0
        p[face == 2, 0] = 0
        p[face == 3, 2] = room.SIZE[2]
        return p + self.rng.normal(0, .01, p.shape)

    def angle(self, a, b):
        return np.degrees(np.arccos(np.clip(a@b, -1, 1)))

    def test_levels_a_tilted_room_and_squares_the_walls(self):
        cameras = [r for _, r in room.views(20, self.rng)]
        xyz = self.points()
        scale, r, shift, _ = orient.upright_transform(xyz@self.turn.T, [self.turn@c for c in cameras])
        self.assertAlmostEqual(np.linalg.det(r), 1, places=6)
        self.assertLess(self.angle(r[1], self.turn[:, 1]), .6)
        wall = r@self.turn[:, 0]
        self.assertGreater(np.abs(wall).max(), np.cos(np.radians(1)))
        placed = scale*(xyz@self.turn.T)@r.T + shift
        self.assertAlmostEqual(np.ptp(np.percentile(placed, [1, 99], axis=0), axis=0).max(), 8, places=3)
        self.assertLess(abs(np.percentile(placed[:, 1], 5)), .15)

    def test_ignores_a_few_sideways_photos(self):
        cameras = [r for _, r in room.views(16, self.rng)]
        for i in range(4):
            cameras[i] = cameras[i]@orient.rotation_about([0, 0, 1], np.pi/2)
        _, r, _, _ = orient.upright_transform(self.points()@self.turn.T, [self.turn@c for c in cameras])
        self.assertLess(self.angle(r[1], self.turn[:, 1]), .6)

    def test_photos_that_all_face_the_same_way(self):
        same = [room.look(np.array([x, 1.4, 0.]), [x, 1.3, 4]) for x in np.linspace(1, 2, 8)]
        up, _ = orient.up_from_cameras([self.turn@c for c in same])
        self.assertLess(self.angle(up, self.turn[:, 1]), 5)

    def test_opening_view_is_a_real_photo_position_that_sees_the_room(self):
        xyz = self.points()
        facing_in, facing_out = np.array([2.5, 1.4, .5]), np.array([2.5, 1.4, 3.9])
        cameras = [(i, c, room.look(c, c+np.array([0, -.1, 1.])), .8, .6)
                   for i, c in enumerate([facing_out, facing_in])]
        view, index = orient.start_view(xyz, cameras)
        self.assertEqual(index, 1)
        self.assertEqual(view['camera'], facing_in.tolist())
        self.assertGreater(view['target'][2], view['camera'][2])

    def test_strays_go_but_the_floor_stays(self):
        xyz = np.vstack([self.points(), [[0, 90, 0]]])
        keep = orient.keep_mask(xyz)
        self.assertFalse(keep[-1])
        self.assertTrue(keep[:-1].all())


class CoverageTests(unittest.TestCase):
    def test_many_photos_of_one_side_do_not_claim_good_room_coverage(self):
        rows = [{'photo': f'{i}.jpg', 'used': True} for i in range(26)]
        directions = np.array([True]*4 + [False]*8)
        summary = report.summarize(rows, directions)
        self.assertEqual(summary['verdict'], 'weak')
        self.assertEqual(summary['directionsPhotographedPercent'], 33)
        self.assertIn('opposite side', summary['advice'][0])


class MatchingTests(TempFolder):
    def test_compares_neighbors_and_lookalikes_only(self):
        rng = np.random.default_rng(1)
        d = [x/np.linalg.norm(x, axis=1, keepdims=True) for x in rng.normal(size=(30, 40, 64))]
        d[25] = d[2]
        pairs = matching.likely_pairs(d, per_photo=4, neighbors=2)
        self.assertIn((2, 25), pairs)
        self.assertIn((10, 12), pairs)
        self.assertLess(len(pairs), 100)
        self.assertEqual(len(matching.likely_pairs(d[:10])), 45)

    def test_refuses_a_changed_download(self):
        source, target = self.tmp / 'model', self.tmp / 'cache' / 'model'
        source.write_bytes(b'changed')
        with self.assertRaisesRegex(RuntimeError, 'Checksum'):
            matching.download(source.as_uri(), '0'*64, target)
        self.assertFalse(target.exists())

    def test_resized_learned_features_keep_the_original_photo_coordinates(self):
        image = self.tmp / 'wide.jpg'
        Image.new('RGB', (1600, 800), 'gray').save(image)
        model = matching.LearnedMatcher.__new__(matching.LearnedMatcher)
        model.features, model.min_score = 1000, .05
        model.extractor = mock.Mock()
        model.extractor.run.return_value = (
            np.array([[[0, 0]]], np.float32),
            np.ones((1, 1, 128), np.float32), np.ones((1, 1), np.float32))
        points, descriptors, size = model.extract(image)
        self.assertEqual(size, (1600, 800))
        self.assertEqual(model.extractor.run.call_args.args[1]['image'].shape, (1, 3, 512, 1024))
        np.testing.assert_allclose(points, [[800, 400]])
        self.assertEqual(descriptors.shape, (1, 128))

    def test_falls_back_when_the_models_cannot_be_fetched(self):
        with mock.patch.object(matching, 'LearnedMatcher', side_effect=OSError('offline')):
            matcher, name = reconstruct_room.choose_matcher('best', lambda *a, **k: None)
        self.assertIsNone(matcher)
        self.assertIn('offline', name)


class ConsistencyTests(unittest.TestCase):
    def test_an_identical_chair_in_another_place_scores_low(self):
        rng = np.random.default_rng(2)
        size = (640, 480)
        scene = rng.uniform((0, 0), size, (400, 2))
        moved = scene + [12, -5]
        inside = np.flatnonzero(np.all((moved > 0) & (moved < size), axis=1))
        same_place = np.stack([inside, inside], axis=1)[::2]
        chair = np.flatnonzero(np.all((scene > 200) & (scene < 330), axis=1))
        other_place = np.stack([chair, chair], axis=1)
        self.assertGreater(consistency.support(scene, moved, size, size, same_place), .4)
        self.assertLess(consistency.support(scene, moved, size, size, other_place), consistency.LINK_SUPPORT)
        self.assertEqual(consistency.support(scene, moved, size, size, chair[:0].reshape(0, 2)), 0)

    def test_doubt_raises_the_bar(self):
        order = {n: i for i, n in enumerate('abcdefgh')}
        links = {('a', 'b'): .06, ('a', 'h'): .06, ('c', 'g'): .2, ('d', 'h'): .3}
        cut = consistency.links_to_cut
        self.assertEqual(cut(links, order, {}), [('a', 'h')])
        self.assertEqual(cut(links, order, {'b': 1}), [('a', 'b'), ('a', 'h')])
        self.assertEqual(cut(links, order, {'g': 1}), [('a', 'h'), ('c', 'g')])
        # A whole doubtful group keeps its own links, so it can settle elsewhere.
        self.assertEqual(cut(links, order, {'c': 1, 'g': 1}), [('a', 'h')])
        self.assertEqual(cut(links, order, {'d': 3}), [('a', 'h'), ('d', 'h')])

    def test_finds_a_photo_in_the_wrong_place(self):
        pycolmap = reconstruct_room.pycolmap
        pycolmap.set_random_seed(0)
        options = pycolmap.SyntheticDatasetOptions()
        options.num_rigs, options.num_cameras_per_rig, options.num_frames_per_rig = 1, 1, 12
        options.num_points3D = 400
        model = pycolmap.synthesize_dataset(options)
        names = sorted(image.name for image in model.images.values())
        wrong, right = model.find_image_with_name(names[0]), model.find_image_with_name(names[5])
        # Move one photo on top of another, while it keeps seeing its own few points.
        for k, point in enumerate(wrong.points2D):
            if point.has_point3D() and k % 4:
                model.delete_observation(wrong.image_id, k)
        wrong.frame.rig_from_world = right.frame.rig_from_world
        self.assertIn(names[0], consistency.doubtful_photos(model))
        self.assertNotIn(names[5], consistency.doubtful_photos(model))


class ReportTests(unittest.TestCase):
    def photo(self, i, sharp=100.):
        return photos.Photo(f'IMG_{i}.jpg', '', f'camera0/{i:03d}.jpg', 4, 3, None, sharp)

    def test_gives_each_unused_photo_its_reason(self):
        items = [self.photo(i) for i in range(6)] + [self.photo(6, sharp=2.)]
        names = [p.working for p in items]
        links = {names[0]: {names[1]: 50, names[5]: 16}, names[1]: {names[0]: 50}, names[5]: {names[0]: 16},
                 names[3]: {names[4]: 30}, names[4]: {names[3]: 30}}
        features = dict.fromkeys(names, 900) | {names[2]: 20}
        placed = {n: {'points': 200, 'errorPixels': .5} for n in names[:2]}
        unclear = report.photo_rows(items, features, links, placed, {names[5]})[5]['reason']
        self.assertIn('more than one part of the room', unclear)
        rows = report.photo_rows(items, features, links, placed)
        self.assertEqual([r['used'] for r in rows], [True, True] + [False]*5)
        for row, text in zip(rows[2:], ['visible detail', 'only with other photos', 'only with other photos',
                                        'too weakly', 'blurry']):
            self.assertIn(text, row['reason'])
        summary = report.summarize(rows)
        self.assertEqual((summary['usedPhotos'], summary['verdict']), (2, 'weak'))
        self.assertIn('IMG_2.jpg to IMG_6.jpg', summary['advice'][0])
        text = report.as_text({'summary': summary, 'photos': rows, 'skippedFiles': ['a.mov']})
        self.assertIn('2 of 7 photos were used', text)
        self.assertIn('a.mov', text)

    def test_measures_directions_and_says_when_a_side_is_missing(self):
        def facing(degrees):
            a = np.radians(degrees)
            return room.look(np.zeros(3), [np.sin(a), 0, -np.cos(a)]), np.radians(35)
        half = report.viewing_directions([facing(a) for a in range(0, 180, 30)])
        full = report.viewing_directions([facing(a) for a in range(0, 360, 30)])
        self.assertTrue(full.all())
        self.assertLess(half.mean(), .75)
        rows = [{'photo': str(i), 'used': True, 'points': 1} for i in range(24)]
        self.assertIn('opposite side', report.summarize(rows, half)['advice'][0])
        self.assertEqual(report.summarize(rows, full)['advice'], [])
        self.assertIn('24 of 24', report.as_text(
            {'summary': report.summarize(rows, full), 'photos': rows, 'skippedFiles': []}))


FIELDS = ['f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'rot_0', 'rot_1', 'rot_2', 'rot_3',
          'scale_0', 'scale_1', 'scale_2', 'x', 'y', 'z']


def ply(rows):
    header = ['ply', 'format binary_little_endian 1.0', f'element vertex {len(rows)}',
              *(f'property float {f}' for f in FIELDS), 'end_header', '']
    return '\n'.join(header).encode() + np.asarray(rows, '<f4').tobytes()


ROW = [.5, -.5, 0, 2, -.5, .5, .5, .5, -3, -4, -5, 1.25, -2.5, .75]


class SplatTests(TempFolder):
    def fake_brush(self, body):
        """A stand-in program that receives Brush's arguments."""
        path = self.tmp / 'brush'
        path.write_text(f'#!{sys.executable}\nimport sys, time, pathlib\n'
                        'out = pathlib.Path(sys.argv[sys.argv.index("--export-path")+1])\n'
                        f'good = {ply([ROW])!r}\n{body}\n')
        path.chmod(0o755)
        return str(path)

    def run_fake(self, body, minutes=1):
        return splats.train(self.fake_brush(body), self.tmp, self.tmp / 'out', 100, 640, minutes,
                            lambda *a, **k: None)

    def test_spz_keeps_position_color_opacity_size_and_rotation(self):
        (self.tmp / 'a.ply').write_bytes(ply([ROW, ROW]))
        splats.write_spz(self.tmp / 'a.spz', splats.read_ply(self.tmp / 'a.ply'))
        raw = gzip.decompress((self.tmp / 'a.spz').read_bytes())
        self.assertEqual(struct.unpack('<IIIBBBB', raw[:16]), (0x5053474E, 2, 2, 0, 12, 0, 0))
        self.assertEqual(len(raw), 16 + 2*19)
        body = raw[16:]
        xyz = [int.from_bytes(body[i:i+3], 'little', signed=True)/4096 for i in (0, 3, 6)]
        self.assertEqual(xyz, [1.25, -2.5, .75])
        self.assertAlmostEqual(body[18]/255, 1/(1+np.exp(-2)), delta=.003)
        self.assertAlmostEqual((body[20]/255-.5)/.15, .5, delta=.02)
        self.assertEqual([body[26+k]/16-10 for k in range(3)], [-3, -4, -5])
        # The quaternion's sign is flipped so that w, which is not stored, is positive.
        np.testing.assert_allclose([body[32+k]/127.5-1 for k in range(3)], [-.5]*3, atol=.01)

    def test_drops_bad_splats(self):
        def row(**changes):
            return [changes.get(f, v) for f, v in zip(FIELDS, ROW)]
        rows = [ROW, row(opacity=-9), row(x=500), row(scale_0=5), row(y=float('nan'))]
        (self.tmp / 'a.ply').write_bytes(ply(rows))
        around = np.random.default_rng(0).uniform(-4, 4, (500, 3))
        self.assertEqual(len(splats.clean(splats.read_ply(self.tmp / 'a.ply'), around)['position']), 1)

    def test_uses_the_newest_complete_export(self):
        result, step, late = self.run_fake(
            '(out/"splat_20.ply").write_bytes(good); (out/"splat_100.ply").write_bytes(good[:-9])')
        self.assertEqual((len(result['position']), step, late), (1, 20, False))

    def test_a_time_limit_keeps_earlier_exports(self):
        _, step, late = self.run_fake('(out/"splat_20.ply").write_bytes(good); time.sleep(60)', minutes=.04)
        self.assertEqual((step, late), (20, True))

    def test_reports_missing_graphics_as_blocked(self):
        with self.assertRaisesRegex(splats.SplatsUnavailable, 'graphics'):
            self.run_fake('sys.exit("No adapter found")')
        with self.assertRaisesRegex(splats.SplatsUnavailable, 'ready-made'), \
                mock.patch.object(splats.platform, 'system', return_value='Plan9'), \
                mock.patch.dict('os.environ', {'AFTERIMAGE_BRUSH': ''}):
            splats.find_brush()


class WholeRunTests(TempFolder):
    def test_photos_become_an_upright_scene_the_app_accepts(self):
        source, out = self.tmp / 'photos', self.tmp / 'out'
        source.mkdir()
        truth = room.write_photos(source)
        Image.new('RGB', (640, 480), 'white').save(source / 'z-blank.jpg')
        brush = SplatTests.fake_brush(self, '(out/"splat_100.ply").write_bytes(good)')
        with mock.patch.dict('os.environ', {'AFTERIMAGE_BRUSH': brush}):
            result = reconstruct_room.reconstruct(source, out, matcher='sift', train_splats=True)

        # The same limits as src/lib/point-scene.ts.
        scene = json.loads((out / 'room.room.json').read_text())
        self.assertEqual(scene['format'], 'afterimage-points-v1')
        self.assertLessEqual(len(scene['title']), 120)
        self.assertLessEqual(len(scene['method']), 200)
        self.assertLessEqual(len(scene['limitations']), 500)
        self.assertEqual((scene['registeredImages'], scene['inputImages']), (12, 13))
        self.assertTrue(100 <= len(scene['points']) <= 250000)
        for x, y, z, r, g, b in scene['points']:
            self.assertLessEqual(max(abs(x), abs(y), abs(z)), 100)
            self.assertTrue(all(isinstance(c, int) and 0 <= c <= 255 for c in (r, g, b)))

        # Up in the result matches up in the made-up room.
        model = reconstruct_room.pycolmap.Reconstruction(out / 'sparse-upright')
        for name, _, rotation, _, _ in reconstruct_room.placed_cameras(model):
            actual = truth[int(Path(name).stem)][1]
            self.assertGreater((actual@rotation.T@[0, 1, 0])[1], np.cos(np.radians(1.5)))

        unused = [r for r in result['photos'] if not r['used']]
        self.assertEqual([r['photo'] for r in unused], ['z-blank.jpg'])
        self.assertIn('visible detail', unused[0]['reason'])
        self.assertEqual(result['splat']['status'], 'ready')
        self.assertTrue((out / 'room.spz').exists())
        self.assertIn('startView', scene)
        self.assertIn('12 of 13 photos were used', (out / 'report.txt').read_text())

    def test_refuses_to_write_photos_into_the_repository(self):
        for i in range(8):
            Image.new('RGB', (64, 48)).save(self.tmp / f'{i}.jpg')
        inside = reconstruct_room.REPOSITORY / 'scene-output'
        with self.assertRaisesRegex(ValueError, 'outside the repository'):
            reconstruct_room.reconstruct(self.tmp, inside)
        self.assertFalse(inside.exists())

    def test_unrelated_photos_fail_with_a_report(self):
        source, out = self.tmp / 'photos', self.tmp / 'out'
        source.mkdir()
        rng = np.random.default_rng(0)
        for i in range(8):
            noise = rng.integers(0, 255, (60, 80, 3), np.uint8)
            Image.fromarray(noise).resize((640, 480)).save(source / f'{i}.jpg')
        with self.assertRaisesRegex(ValueError, 'report.txt'):
            reconstruct_room.reconstruct(source, out, matcher='sift')
        self.assertIn('0 of 8 photos were used', (out / 'report.txt').read_text())
        self.assertEqual(json.loads((out / 'progress.json').read_text())['stage'], 'failed')


if __name__ == '__main__':
    unittest.main()
