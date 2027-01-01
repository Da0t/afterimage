# Turn photos into a room

The local command-line pipeline attempts to reconstruct overlapping photos into a scene the app can open. It uses local compute and no paid provider API. Initial model/binary downloads need network access; input photos are not uploaded by the pipeline. Reconstruction can fail or produce incomplete geometry.

**Current owner instruction: photo-to-room testing and fixes are authorized, with zero spending.** Use local compute and keep source photos and generated scenes outside the repository.

The configured app now builds locally from photo uploads at `/build-room`, with progress, cancellation and direct opening. Normal use needs no Terminal. The commands below remain developer setup/CLI tools; the old command guide is at `/build-room/manual`. See [local builder limits](../docs/LOCAL-BUILDER.md).

## Set up once

Python 3.12 to 3.14, from the repository folder:

```sh
python3 -m venv .venv-reconstruction
.venv-reconstruction/bin/pip install -r scripts/reconstruction-requirements.txt
```

## Run

```sh
.venv-reconstruction/bin/python scripts/reconstruct_room.py ~/Pictures/living-room ~/Desktop/living-room-scene
```

Add `--splats` for a fuller picture made of Gaussian splats. This needs a compatible GPU/graphics backend and sufficient memory. Brush v0.3.0 availability and performance on the target Mac have not been verified; do not assume every recent Mac can run it.

For a single photo (an old print, a screenshot, one phone picture):

```sh
.venv-reconstruction/bin/python scripts/photo_to_room.py ~/Pictures/one-photo ~/Desktop/one-photo-scene
```

It writes the same files in a few seconds, uses no GPU and needs no Brush. With several photos in the folder it uses the sharpest one.

The output folder must be new and outside the repository. It will contain:

| File | Use |
| --- | --- |
| `room.room.json` | Measured points. Choose it under **Open a scene** |
| `room.spz` | Splat scene, only with `--splats`. Choose it the same way |
| `report.txt` | Which photos were used, why the others were not, and what to photograph next |
| `view.json` | A good opening camera for both scenes. `room.room.json` also carries it as `startView` |

The other files are working data. The folder holds copies of your photos, so keep it private. The copies have no location data.

## Photos that work

- Take 20 to 40 photos of one room on one day. HEIC, JPEG and PNG all work.
- Step sideways between photos. Each should share about two thirds of its view with the one before.
- Hold the camera level, and stand back far enough to see several objects at once.
- Keep lamps, doors and furniture as they are until you finish.
- Close-ups of matching chairs, blank walls and mirrors are hard to place. Include something unique in the frame.

## How it works

1. ALIKED and LightGlue, two small open models, find the same details in different photos. SIFT adds more. If the models cannot be downloaded, SIFT works alone and the report says so.
2. COLMAP works out where each photo was taken and measures points in 3D.
3. Photos that contradict the rest are left out. This matters when a room has identical furniture, because a photo of one chair can fit neatly onto another.
4. The room is turned upright using the way the photos were held and the flat surfaces in the room, then squared to its walls.
5. With `--splats`, [Brush](https://github.com/ArthurBrussee/brush) trains the splats, and the result is saved as SPZ.

Limits: up is an estimate and can be a few degrees off. Size is not to scale. Height zero is the lowest measured surface, not a detected floor. Anything not photographed stays empty.

## Downloads

The learned matcher runs one photo/pair at a time and bounds feature extraction to a 1024-pixel long edge to fit smaller Macs. Features are mapped back to the prepared photo coordinates before geometric solving. Progress includes photo/pair counts.

The first run fetches about 50 MB of models from COLMAP's GitHub releases. `--splats` fetches Brush v0.3.0 from its own. Both are checked against fixed checksums and kept in `~/.cache/afterimage`. Set `AFTERIMAGE_CACHE` to move that folder, or `AFTERIMAGE_BRUSH` to use your own copy of Brush.

| Tool | License |
| --- | --- |
| COLMAP, ALIKED | BSD-3-Clause |
| LightGlue, Brush | Apache-2.0 |
| Depth Anything V2 Small (one-photo rooms, 99 MB ONNX from `onnx-community/depth-anything-v2-small`) | Apache-2.0 |

## Tests

These offline unit tests use a made-up room. Running them does not establish reconstruction quality; real photo jobs must be reported separately.

```sh
.venv-reconstruction/bin/python -m unittest discover scripts/tests
```

They run offline on a made-up room.

## Open a real reconstruction in the browser test

Keep the output outside the repository, then run this opt-in acceptance check:

```sh
AFTERIMAGE_RECONSTRUCTION_OUTPUT="/absolute/path/to/scene-output" pnpm exec playwright test e2e/reconstruction.spec.ts --project=desktop --workers=1
```

It opens the generated point and SPZ files in an isolated signed-out test browser, captures viewer screenshots beside the scene files and checks for import/runtime failures. It does not log in, upload the scene, use provider APIs or establish visual completeness. Without the environment variable these two checks are skipped. If only the point stage succeeded, select it with `--grep room.room.json` and report the splat stage separately.
