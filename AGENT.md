# Edgefall Isle

An original voxel sandbox for desktop Chrome. You stand on a floating sky island, mine its
grass, dirt, stone and timber, and build wherever you like. Everything you see is drawn by the
game's own code: pixel textures are painted onto a canvas at load time, and the only library is
Three.js, vendored as a single minified module under `game/vendor/`. No asset, font or sound is
loaded from the network, and there is no build step.

The island is coming apart. A crumble timer peels away its outer ring every few seconds, and the
player has to bridge out to five shrine islets, finish each ghost pattern and carry its Skygem
home before the last ring goes. A golden Sky Relic waits on the hidden islet for anyone curious
enough to look. The title card, in-play HUD, synthesized sound, win and loss cards and the fresh
run afterwards are all complete.

## Running it

```
node serve.ts
```

Then open <http://localhost:8080> in desktop Chrome. Append `?seed=N` for a repeatable island.

Click the title card to capture the mouse.

| Input | Action |
| --- | --- |
| `W A S D` | walk |
| `Space` | jump |
| Mouse | look |
| Hold left mouse | mine the aimed block; it breaks after its own mining time |
| Right mouse | place the selected carried block against the clicked face |
| `1`–`5` / mouse wheel | choose Grass, Dirt, Stone, Timber or Starite Ore |
| `Esc` | release the mouse and pause |
| `R` | after an ending, start a fresh run |

## The world

- A main island with a 26 × 26 grass top, two dirt layers and two tapering stone layers, so it
  reads as a floating island from below. Six Starite Ore blocks are buried in its stone.
- Three timber-and-leaf trees and two stone outcrops on the surface.
- Five small shrine islets, 4 × 4 to 6 × 6 pads of dirt over stone, drifting 8 to 16 blocks
  beyond the island edge at heights from 3 blocks below to 3 above. Each has a small stone
  pedestal and one or two Starite Ore blocks set into the pad.
- Each shrine islet carries one ghost pattern — Arch, Steps, Gate, Crown or Spire, five to
  eight blocks — floating just above its pad. A Skygem Crystal hangs, dim and locked, above
  each pedestal until its pattern is finished.
- A hidden 3 × 3 islet below and off the south-east corner, holding a golden Sky Relic on a
  pedestal. It cannot be seen from the spawn point, and it is never required.

## The run

- The crumble countdown starts at 14 s. When it ends, the current outer ring shakes and flashes
  red for 3 s, then its blocks fall into the void; then the next countdown begins. Island
  integrity is the percentage of the original island blocks still in place.
- Finishing a shrine pattern locks it forever, wakes its Skygem, and the gem sinks to the
  pedestal with a chime. Touching it adds 150 points and shortens the next countdown:
  14, 12, 10, 9, 8 seconds.
- Mining Starite Ore adds 25 points; the optional Sky Relic adds 300.
- All five Skygems stop the crumble and win. Falling into the void below the island, or losing
  the last island block to the crumble, ends the run. The end card shows the result, gems, score
  and the best score of this visit; `R` or its button starts a fresh run on a rebuilt island.

## Blocks

| Block | Placeable | Mining time |
| --- | --- | --- |
| Grass | yes | 0.6 s |
| Dirt | yes | 0.6 s |
| Stone | yes | 1.1 s |
| Timber | yes | 0.35 s |
| Leaf | no, but mineable | instant |
| Starite Ore | yes | 1.9 s |
| Skygem Crystal | no | never breaks |

Each block's texture is painted procedurally in `blocks.js` (flat colour plus noise speckles;
Starite Ore is grey stone with glowing cyan flecks). The atlas, all face shading and the hotbar
icons come from those same pixels.

## Files

- `game/index.html` — page shell: the canvas, the title card, the in-play HUD and the end card.
- `game/style.css` — all styling for the title card, crosshair, mining meter, hotbar and toast.
- `game/src/blocks.js` — the seven block kinds, their properties, the procedural texture atlas,
  face tiles, and hotbar icons.
- `game/src/worldgen.js` — seeded generation of the main island, trees, outcrops, the five shrine
  islets and the hidden islet. Exposes the grid, spawn point, `shrineSites`, `hiddenSite`,
  `islandBounds` and `regenerate()` for a fresh run.
- `game/src/mesher.js` — builds one terrain mesh from the grid, skipping faces between solid
  blocks, with baked face shading; rebuilds it after a block changes.
- `game/src/player.js` — pointer-lock look, WASD movement, gravity, space-bar jump, voxel box
  collision and respawn after a fall.
- `game/src/mining.js` — the camera-centre voxel raycast (6-block reach), mining progress, the
  inventory, face-adjacent placement, hotbar selection and the aim highlight. Refuses to mine
  shrine-bound blocks.
- `game/src/crumble.js` — the crumble clock, warning overlay, outer-ring peeling, falling-block
  animation and island integrity.
- `game/src/shrines.js` — the five ghost patterns, translucent kind-tinted ghosts, lock-in
  sparkles and rings, the locked-cell set and the nearest shrine's matched count.
- `game/src/gems.js` — the five pulsing Skygems, their descent, touch collection, and the hidden
  Sky Relic. Sound comes from `audio.js` through its callbacks.
- `game/src/hud.js` — paints Skygems, the crumble clock, score, island integrity, the nearest
  shrine's matched count and the carried-block inventory.
- `game/src/audio.js` — every sound, synthesized with WebAudio (knock, thock, sparkle, chime,
  rumble, win and lose stingers); no audio files.
- `game/src/particles.js` — block-coloured chips thrown out of a mined block.
- `game/src/main.js` — boots the renderer, sky, sun and clouds, wires the player, interaction,
  crumble, shrines, gems, HUD and audio, keeps score, runs the fixed-step loop and the
  end/restart flow.
- `game/vendor/three.module.min.js` — Three.js r170, MIT, unmodified.

## Checking a run

`window.__edgefall` holds a read-only state snapshot (including the HUD's rendered values),
`advance(seconds)` to step the simulation without a pointer lock, and teleport/mine/place hooks.
The card is readable state-first: a headless Chromium in this container loses its WebGL context,
so checks should read the snapshot and DOM rather than judge pixels. Score and best score live in
`main.js`.
