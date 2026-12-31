# Local photo-to-room validation

The owner authorized real-photo reconstruction testing after sponsor setup. Zero spending remains in force. No paid provider, cloud sandbox, image-generation API or remote photo upload is used by this pipeline.

## Inputs and boundaries

- 26 overlapping ETH3D Office photographs already present in the owner's Desktop photo kit.
- Dataset attribution and CC BY-NC-SA terms are retained in that kit. The files and generated scenes remain outside Git. Permission for a public prize-event demo using these assets has not been established.
- Apple M3 Mac with 8 GB of unified memory; Python 3.13, pycolmap 4.2.1, local CPU feature matching and optional Brush v0.3.0 training.
- This tests reconstruction of a photographed office. It does not reconstruct an unseen historical room, establish metric scale, or verify saving through the owner's real sign-in.

## Problems found and fixed

1. The existing Python environment lacked ONNX Runtime and HEIF support. Installed the pinned reconstruction requirements in its isolated virtual environment.
2. Python.org's macOS install had no default CA file, causing verified model/Brush downloads to fail. Added the pinned certifi roots to the normal SSL context; hostname/certificate verification and fixed download checksums remain enforced.
3. Parallel full-resolution learned extraction was too heavy for this machine. Bound learned inputs to a 1024-pixel long edge, process one photo/pair at a time, and map features back into the prepared photo's coordinates before combining them with SIFT/COLMAP. Added coordinate regression coverage and photo/pair progress counts.
4. Photo registration percentage alone could overstate room coverage. The summary now also accounts for the directions photographed, with regression coverage.
5. Visual inspection caught the old lounge frame being shown after local SPZ success was reported. The engine now waits for at least one render of the new scene and settled splat sorting before reporting success. The acceptance check waits for that readiness plus stable frames.
6. Brush wrote GPU autotune caches into the repository working directory. Training now runs in its external output folder, resolves paths before changing working directory, and ignores the existing local cache.
7. Added an opt-in browser acceptance check for actual reconstruction files, separate from the generated fixture tests. It loads files locally and captures viewer images without logging in or uploading the result.

## Evidence so far

The initial SIFT fallback registered 20 of 26 photos and produced 847 measured points in 64.5 seconds. Brush was blocked by the certificate issue in that run. Its actual `.room.json` opened successfully in the signed-out production browser test. This sparse result is not a dense room or a trained splat.

The corrected learned-matcher run registered 18 of 26 photos after rejecting inconsistent placements, retained 2,459 measured points and produced 3,087 real trained splats after 1,000 steps at an 800-pixel resolution. Total time was 383.8 seconds; the final training/preparation stage took about 41 seconds. It reports partial coverage. Both actual files passed browser import checks. After fixing render readiness, visual inspection confirmed the office windows/desks/chairs rather than the old lounge frame. The short-training result is recognizable but blurry. A longer quality run is recorded below when complete; neither is described as a complete room. A mock Brush test is not evidence of real Gaussian training.

## Reproduce

Follow [the reconstruction setup](../scripts/README.md), then use a new output directory outside Git:

```sh
.venv-reconstruction/bin/python scripts/reconstruct_room.py "/path/to/overlapping-room-photos" "/path/to/new-output" --splats --splat-steps 1000 --splat-resolution 800 --splat-minutes 6
AFTERIMAGE_RECONSTRUCTION_OUTPUT="/path/to/new-output" pnpm exec playwright test e2e/reconstruction.spec.ts --project=desktop --workers=1
```

The short training run is a smoke test, not a quality preset. The normal CLI default is 7000 steps. Opening a scene is a local preview; keeping it in a signed-in room is a separate private upload action. The browser photo-check form does not launch reconstruction: it checks measurements and records an owner decision with Mastra/Convex. Actual reconstruction is currently a local command.

## Longer training checkpoint

Reused only the cameras estimated by the corrected run (not the dataset's supplied calibration) and trained at a 1200-pixel resolution with a 7000-step target and a six-minute local limit. The limit retained the last complete export at step 2800: 6,038 cleaned splats, about 0.1 MB, after 361 seconds. It did not finish all 7000 steps. The geometric coverage remains partial; more training cannot recover unseen or rejected views.

## Verification boundaries

- Typecheck/lint passed.
- 163 app unit tests passed; one opt-in live search test was skipped.
- All 28 Python reconstruction tests passed, including synthetic whole-pipeline checks. Five splat-process tests also passed after changing the subprocess working directory.
- All 13 desktop viewer/reconstruction browser checks passed after the render-readiness fix, covering actual scene imports, navigation, switching, invalid inputs and recovery. These run against a signed-out local production build.
- Both longer-trained output checks passed, including camera movement and reset (two additional desktop tests). Visual inspection confirmed the same office; edges are sharper than the short pass but the scene remains blurry and incomplete.
- No real owner login, cloud save/reload, collaborator session or provider acceptance is implied by these checks. No photos/scenes were uploaded and no paid API, purchase or billing change occurred.
