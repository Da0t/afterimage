# Third-party data and tools

## Built-in lounge

`public/rooms/lounge.spz` and `lounge.webp` derive from the Lounge recording by Qian-Yi Zhou and Vladlen Koltun, *Dense Scene Reconstruction with Points of Interest*, SIGGRAPH 2013. The [authors' data page](https://qianyi.info/scenedata.html) allows use for any purpose with proper attribution. Preserve the visible credit in the app. Source archive/mesh: [Open3D downloads](https://github.com/isl-org/open3d_downloads), release `20220301-data`.

The preparation adjusted orientation, density, color and lighting. It is a pre-existing research scene, not a room reconstructed by Afterimage from user photos. See [preparation scripts](scripts/room-scan/README.md). Example memories are invented, not statements by the original researchers or occupants.

## Separate sample photo kit

The ETH3D office kit on the owner's Desktop is outside this repository. [ETH3D](https://www.eth3d.net/) distributes its data under CC BY-NC-SA 4.0. Do not describe those photos as unrestricted demo assets. Their suitability for a public prize submission has not been established; use owner-authorized captures or otherwise appropriately licensed material for the final demonstration.

## Test photos in this repository

`test-photos/living-room` contains frames of the Mip-NeRF 360 "room" scene (Barron et al., CVPR 2022), CC BY 4.0 as stated by its authors. `test-photos/lounge` contains color frames of the Zhou and Koltun Lounge recording, usable for any purpose with attribution. `test-photos/old-print` is a public-domain 1958 photograph from the U.S. National Archives, via Wikimedia Commons. Full credits are in [test-photos/README.md](test-photos/README.md).

## Dependencies and reconstruction

Rooms from one photo use Depth Anything V2 Small (Lihe Yang et al., *Depth Anything V2*, NeurIPS 2024), Apache-2.0, in the ONNX export published by `onnx-community/depth-anything-v2-small`. The local builder downloads the full ONNX model on first use and checks it against a pinned SHA-256; the browser downloads the quantized `model_quantized.onnx` export from Hugging Face and the onnxruntime-web runtime (MIT) from jsDelivr. Neither is stored in this repository. The larger Depth Anything V2 models are CC BY-NC 4.0 and are not used.


Dependency licenses remain with their packages; removal of an unused sponsor SDK does not change those licenses. Local reconstruction uses COLMAP/ALIKED (BSD-3-Clause) and LightGlue/Brush (Apache-2.0); preserve upstream notices when redistributing tools/models. Model/binary downloads and hardware requirements are described in [scripts/README.md](scripts/README.md). This notice is not a blanket license for arbitrary online photos or family media.
