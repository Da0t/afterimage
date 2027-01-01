# Test photos

Real photographs of real rooms for testing **Build your room** (`/build-room`). Research data, not anyone's family memories: don't present them as our own rooms.

**One photo** works anywhere, including the live site: press **Turn a photo into a room** and choose a file from `one-photo/` or `old-print/`. It builds in the browser in seconds (the first time also downloads a 27 MB model).

**Many photos** (a room you can walk through): choose **all photos in one folder** (don't mix rooms) on **Build a room you can walk through**. That runs only on a local checkout with `AFTERIMAGE_LOCAL_RECONSTRUCTION=true` (see [scripts/README.md](../scripts/README.md)).

- `one-photo/`: one recent photo. Start here.
- `old-print/`: a scanned 1958 print with its white border; the app trims the border and says so.
- `living-room/`: 75 overlapping photos on Quick preview took 24.5 minutes on an 8 GB MacBook and placed 36 of 75 photos. Most of the time is matching photos; more than about 75 photos can hit the 45 minute build limit. **Improve room quality** afterwards adds detail without matching again.

Automated check of one-photo rooms in the browser (real model, needs internet):

```sh
AFTERIMAGE_REAL_PHOTO_ROOM=1 pnpm exec playwright test photo-room.real
```

Automated check of the local builder, from the repo root:

```sh
AFTERIMAGE_TEST_PHOTOS="$PWD/test-photos/one-photo" pnpm exec playwright test --config=playwright.local.config.ts local-build.real
# Add AFTERIMAGE_NATIVE_GRAPHICS=1 so a 335,000-splat room renders on the real GPU.
```

| Folder | Photos | Source and license |
| --- | --- | --- |
| `one-photo/` | 1 JPG from `living-room/` | Same as below |
| `old-print/` | 1 JPG, 1920×1882, a family watching television in 1958, scanned print with border | [Family watching television 1958](https://commons.wikimedia.org/wiki/File:Family_watching_television_1958.jpg), U.S. National Archives. Public domain (work of the U.S. federal government), 1920 px copy from Wikimedia Commons. |
| `living-room/` (recommended) | 75 JPG, 1557×1038, a lived-in living room photographed all the way around | "room" scene of [Mip-NeRF 360](https://jonbarron.info/mipnerf360/), 75 evenly spaced frames of `images_2`. Jonathan T. Barron, Ben Mildenhall, Dor Verbin, Pratul P. Srinivasan, Peter Hedman, *Mip-NeRF 360: Unbounded Anti-Aliased Neural Radiance Fields*, CVPR 2022. CC BY 4.0, as stated by the authors on [the SMERF page](https://smerf-3d.github.io/). |
| `lounge/` | 48 PNG, 640×480, quick to test | Lounge recording by Qian-Yi Zhou and Vladlen Koltun, *Dense Scene Reconstruction with Points of Interest*, SIGGRAPH 2013. Usable for any purpose with attribution ([terms](https://www.qianyi.info/scenedata.html)). Same room as the built-in scan. |

Original filenames are kept. Images are unmodified apart from the dataset authors' own downscaling. The ETH3D office set is deliberately not included here because of its noncommercial share-alike license.
