# YouTube Upload Package — `vox01-short-greedy-meshing`

## Title Options
1. **How One Simple Loop Deleted 94% of Minecraft's Triangles** *(Recommended)*
2. **Minecraft Blocks Are Lying to Your GPU (99.8% Cut)**
3. **Why Naive Voxel Games Die at 3,072 Quads**

## Description
Minecraft looks like simple cubes, yet drawing every block as 6 faces destroys your frame rate.

Just one solid `8×8×8` cube needs **3,072 quads** (6,144 triangles). Hidden face culling drops that to **384 quads** (-87.5%). Greedy meshing merges matching neighbor faces into just **6 quads** — a **99.8% cut**.

On a real `32³` terrain chunk, greedy meshing drops vertex counts from **72,792 down to 4,092** (-94.38%).

The twist? Merging quads breaks vertex ambient occlusion diagonals — unless you flip the split edge based on opposite corner shadow sums.

Sources:
- Mikola Lysenko (2012) — *Meshing in a Minecraft Game*: https://0fps.net/2012/06/30/meshing-in-a-minecraft-game/
- Giawa (2013) — *Voxel Greedy Meshing Benchmark*: http://vodacek.zvb.cz/archiv/339.html

#GameDev #3DGraphics #Minecraft #ThreeJS #StaticCast

## Pinned Comment Draft
Wait until you see what happens when you add *textures* to greedy-meshed quads — standard UVs stretch across the whole merged wall unless you use `fract()` in the fragment shader or texture arrays. Want part 2 on that?
