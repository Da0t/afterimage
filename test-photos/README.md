# Test photos

Real photographs of real rooms for testing **Build your room** (`/build-room`). Research data, not anyone's family memories: don't present them as our own rooms.

Choose **all photos in one folder** (don't mix rooms) and press **Build room**. Building runs only on a local checkout with `AFTERIMAGE_LOCAL_RECONSTRUCTION=true` (see [scripts/README.md](../scripts/README.md)); the live site can't build rooms.

- `one-photo/`: one photo becomes a 3D room in about 6 seconds of processing (first run also downloads a free 99 MB depth model). Start here.
- `living-room/`: 75 overlapping photos on Quick preview took 24.5 minutes on an 8 GB MacBook and placed 36 of 75 photos. Most of the time is matching photos; more than about 75 photos can hit the 45 minute build limit. **Improve room quality** afterwards adds detail without matching again.

Automated check, from the repo root:

```sh
AFTERIMAGE_TEST_PHOTOS="$PWD/test-photos/one-photo" pnpm exec playwright test --config=playwright.local.config.ts local-build.real
# Add AFTERIMAGE_NATIVE_GRAPHICS=1 so a 335,000-splat room renders on the real GPU.
```

| Folder | Photos | Source and license |
| --- | --- | --- |
| `one-photo/` | 1 JPG from `living-room/` | Same as below |
| `living-room/` (recommended) | 75 JPG, 1557×1038, a lived-in living room photographed all the way around | "room" scene of [Mip-NeRF 360](https://jonbarron.info/mipnerf360/), 75 evenly spaced frames of `images_2`. Jonathan T. Barron, Ben Mildenhall, Dor Verbin, Pratul P. Srinivasan, Peter Hedman, *Mip-NeRF 360: Unbounded Anti-Aliased Neural Radiance Fields*, CVPR 2022. CC BY 4.0, as stated by the authors on [the SMERF page](https://smerf-3d.github.io/). |
| `lounge/` | 48 PNG, 640×480, quick to test | Lounge recording by Qian-Yi Zhou and Vladlen Koltun, *Dense Scene Reconstruction with Points of Interest*, SIGGRAPH 2013. Usable for any purpose with attribution ([terms](https://www.qianyi.info/scenedata.html)). Same room as the built-in scan. |

Original filenames are kept. Images are unmodified apart from the dataset authors' own downscaling. The ETH3D office set is deliberately not included here because of its noncommercial share-alike license.
