# The built-in room

`public/rooms/lounge.spz` is a real lounge, made from the "Lounge" recording by
Qian-Yi Zhou and Vladlen Koltun: "Dense Scene Reconstruction with Points of
Interest", SIGGRAPH 2013. Their page says the data can be used for any purpose
with proper attribution: http://qianyi.info/scenedata.html. The app credits
them on screen. Keep that credit wherever the room is shown.

Data: `LoungeRGBDImages.zip` and the scan mesh, from
https://github.com/isl-org/open3d_downloads (release `20220301-data`).

1. `color.py` samples points on the mesh and colors each one from the sharpest
   photos that see it, using the recorded camera path and depth.
2. `shape.py` levels the room, thins the points, fades the unfinished edges to
   the page color and writes the splats. Lighting and color were adjusted.

These are the working scripts used once, not a tool for other rooms.
`lounge.webp` is a still of the result, shown when the browser cannot draw it.
