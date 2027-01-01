# Test photos

Real photographs of real rooms for testing **Build your room** (`/build-room`). Research data, not anyone's family memories: don't present them as our own rooms.

Choose **all photos in one folder** (don't mix rooms), pick a quality and press **Build room**. Building runs only on a local checkout with `AFTERIMAGE_LOCAL_RECONSTRUCTION=true` (see [scripts/README.md](../scripts/README.md)); the live site can't build rooms. A first build of 100 photos takes roughly 20 to 35 minutes on a laptop, mostly matching photos. **Improve room quality** afterwards adds detail without matching again.

Automated check, from the repo root:

```sh
AFTERIMAGE_TEST_PHOTOS="$PWD/test-photos/living-room" pnpm exec playwright test --config=playwright.local.config.ts local-build.real
```

| Folder | Photos | Source and license |
| --- | --- | --- |
| `living-room/` (recommended) | 100 JPG, 1557×1038, a lived-in living room photographed all the way around | "room" scene of [Mip-NeRF 360](https://jonbarron.info/mipnerf360/), every ~3rd frame of `images_2`. Jonathan T. Barron, Ben Mildenhall, Dor Verbin, Pratul P. Srinivasan, Peter Hedman, *Mip-NeRF 360: Unbounded Anti-Aliased Neural Radiance Fields*, CVPR 2022. CC BY 4.0, as stated by the authors on [the SMERF page](https://smerf-3d.github.io/). |
| `lounge/` | 48 PNG, 640×480, quick to test | Lounge recording by Qian-Yi Zhou and Vladlen Koltun, *Dense Scene Reconstruction with Points of Interest*, SIGGRAPH 2013. Usable for any purpose with attribution ([terms](https://www.qianyi.info/scenedata.html)). Same room as the built-in scan. |

Original filenames are kept. Images are unmodified apart from the dataset authors' own downscaling. The ETH3D office set is deliberately not included here because of its noncommercial share-alike license.
