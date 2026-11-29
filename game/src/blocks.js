// The seven block kinds of Edgefall Isle, and the pixel textures they are drawn from.
// Every texture is painted here, in code, on a 64 by 64 canvas atlas; nothing is loaded.
import * as THREE from '../vendor/three.module.min.js';

const TILE_PIXELS = 16;
const ATLAS_COLUMNS = 4;
const ATLAS_PIXELS = TILE_PIXELS * ATLAS_COLUMNS;

/** Slots in the painted atlas. Each block picks one for its top, side and bottom faces. */
const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  TIMBER_SIDE: 4,
  TIMBER_TOP: 5,
  LEAF: 6,
  STARITE_ORE: 7,
  SKYGEM_CRYSTAL: 8,
};

/** Block ids. AIR is the empty cell; every other id is a solid, visible block. */
export const BLOCK = Object.freeze({
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  TIMBER: 4,
  LEAF: 5,
  STARITE_ORE: 6,
  SKYGEM_CRYSTAL: 7,
});

/** Each kind: what it is called, how it looks, whether it can be placed, and how long it takes to mine. */
export const BLOCKS = [
  { id: BLOCK.AIR, name: 'Air', solid: false, placeable: false, mineSeconds: 0, tiles: null },
  {
    id: BLOCK.GRASS,
    name: 'Grass',
    solid: true,
    placeable: true,
    mineSeconds: 0.6,
    tiles: { top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, bottom: TILE.DIRT },
  },
  {
    id: BLOCK.DIRT,
    name: 'Dirt',
    solid: true,
    placeable: true,
    mineSeconds: 0.6,
    tiles: { top: TILE.DIRT, side: TILE.DIRT, bottom: TILE.DIRT },
  },
  {
    id: BLOCK.STONE,
    name: 'Stone',
    solid: true,
    placeable: true,
    mineSeconds: 1.1,
    tiles: { top: TILE.STONE, side: TILE.STONE, bottom: TILE.STONE },
  },
  {
    id: BLOCK.TIMBER,
    name: 'Timber',
    solid: true,
    placeable: true,
    mineSeconds: 0.35,
    tiles: { top: TILE.TIMBER_TOP, side: TILE.TIMBER_SIDE, bottom: TILE.TIMBER_TOP },
  },
  {
    id: BLOCK.LEAF,
    name: 'Leaf',
    solid: true,
    placeable: false,
    mineSeconds: 0,
    tiles: { top: TILE.LEAF, side: TILE.LEAF, bottom: TILE.LEAF },
  },
  {
    id: BLOCK.STARITE_ORE,
    name: 'Starite Ore',
    solid: true,
    placeable: true,
    mineSeconds: 1.9,
    tiles: { top: TILE.STARITE_ORE, side: TILE.STARITE_ORE, bottom: TILE.STARITE_ORE },
  },
  {
    id: BLOCK.SKYGEM_CRYSTAL,
    name: 'Skygem Crystal',
    solid: true,
    placeable: false,
    mineSeconds: Infinity,
    tiles: { top: TILE.SKYGEM_CRYSTAL, side: TILE.SKYGEM_CRYSTAL, bottom: TILE.SKYGEM_CRYSTAL },
  },
];

/** The blocks a player can carry and place, in hotbar order (number keys 1 to 5). */
export const PLACEABLE_BLOCKS = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.TIMBER, BLOCK.STARITE_ORE];

/** The atlas face order the mesher uses: +X, -X, +Y, -Y, +Z, -Z. */
export function tileForFace(blockId, face) {
  const tiles = BLOCKS[blockId].tiles;
  if (face === 2) return tiles.top;
  if (face === 3) return tiles.bottom;
  return tiles.side;
}

// ---- texture painting -------------------------------------------------------

let speckleState = 0x5eed1234;
/** A small repeatable random number source, so the art is the same on every visit. */
function speckle() {
  speckleState = (speckleState * 1664525 + 1013904223) >>> 0;
  return speckleState / 4294967296;
}

function speckleRect(ctx, ox, oy, count, colors, maxSize = 1) {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = colors[Math.floor(speckle() * colors.length)];
    const size = 1 + Math.floor(speckle() * maxSize);
    ctx.fillRect(ox + Math.floor(speckle() * (TILE_PIXELS - size)), oy + Math.floor(speckle() * (TILE_PIXELS - size)), size, size);
  }
}

function paintGrassTop(ctx, ox, oy) {
  ctx.fillStyle = '#5c9a4b';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  speckleRect(ctx, ox, oy, 70, ['#69ad57', '#4f8a41', '#78b962', '#548f45'], 2);
  speckleRect(ctx, ox, oy, 14, ['#e8d77a', '#f2e6a0'], 1);
}

function paintGrassSide(ctx, ox, oy) {
  paintDirt(ctx, ox, oy);
  for (let x = 0; x < TILE_PIXELS; x += 1) {
    const depth = 3 + Math.floor(speckle() * 3);
    ctx.fillStyle = x % 3 === 0 ? '#69ad57' : '#5c9a4b';
    ctx.fillRect(ox + x, oy, 1, depth);
    if (speckle() < 0.35) {
      ctx.fillStyle = '#4f8a41';
      ctx.fillRect(ox + x, oy + depth, 1, 1);
    }
  }
}

function paintDirt(ctx, ox, oy) {
  ctx.fillStyle = '#7b5638';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  speckleRect(ctx, ox, oy, 60, ['#8a6443', '#68472e', '#745033', '#956f4d'], 2);
  speckleRect(ctx, ox, oy, 8, ['#a1825f', '#5c3f28'], 2);
}

function paintStone(ctx, ox, oy) {
  ctx.fillStyle = '#7d8892';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  speckleRect(ctx, ox, oy, 70, ['#8b96a0', '#6c7781', '#939da6', '#727d87'], 2);
  ctx.fillStyle = '#66717a';
  for (let i = 0; i < 3; i += 1) {
    let x = Math.floor(speckle() * TILE_PIXELS);
    for (let y = Math.floor(speckle() * 6); y < TILE_PIXELS; y += 1) {
      ctx.fillRect(ox + x, oy + y, 1, 1);
      if (speckle() < 0.5) x += 1;
    }
  }
}

function paintTimberSide(ctx, ox, oy) {
  ctx.fillStyle = '#8a5c36';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  for (let x = 0; x < TILE_PIXELS; x += 1) {
    if (x % 4 === 0) {
      ctx.fillStyle = '#744a2b';
      ctx.fillRect(ox + x, oy, 1, TILE_PIXELS);
    } else if (x % 4 === 2) {
      ctx.fillStyle = '#9c6b40';
      ctx.fillRect(ox + x, oy, 1, TILE_PIXELS);
    }
  }
  speckleRect(ctx, ox, oy, 22, ['#a97a4d', '#6b4427'], 1);
}

function paintTimberTop(ctx, ox, oy) {
  ctx.fillStyle = '#bd8d58';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  ctx.strokeStyle = '#8a5c36';
  for (let ring = 2; ring < 8; ring += 2) {
    ctx.strokeRect(ox + ring, oy + ring, TILE_PIXELS - ring * 2, TILE_PIXELS - ring * 2);
  }
  ctx.fillStyle = '#a1744a';
  ctx.fillRect(ox + 7, oy + 7, 2, 2);
}

function paintLeaf(ctx, ox, oy) {
  ctx.fillStyle = '#3f7d55';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  speckleRect(ctx, ox, oy, 80, ['#4f9464', '#326b46', '#5ca875', '#2b5d3d'], 2);
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = '#79b98c';
    ctx.fillRect(ox + Math.floor(speckle() * 14), oy + Math.floor(speckle() * 14), 2, 1);
  }
}

function paintStarite(ctx, ox, oy) {
  paintStone(ctx, ox, oy);
  for (let i = 0; i < 9; i += 1) {
    const x = 1 + Math.floor(speckle() * 13);
    const y = 1 + Math.floor(speckle() * 13);
    ctx.fillStyle = '#1c8f9e';
    ctx.fillRect(ox + x - 1, oy + y, 3, 1);
    ctx.fillRect(ox + x, oy + y - 1, 1, 3);
    ctx.fillStyle = '#7ef4ff';
    ctx.fillRect(ox + x, oy + y, 2, 2);
    ctx.fillStyle = '#e6ffff';
    ctx.fillRect(ox + x, oy + y, 1, 1);
  }
}

function paintCrystal(ctx, ox, oy) {
  ctx.fillStyle = '#6f63b8';
  ctx.fillRect(ox, oy, TILE_PIXELS, TILE_PIXELS);
  const facets = [
    ['#8d80da', [[0, 0], [7, 0], [4, 9], [0, 6]]],
    ['#564ba0', [[9, 0], [16, 0], [16, 5], [10, 10]]],
    ['#a79cf0', [[0, 8], [5, 10], [3, 16], [0, 16]]],
    ['#7a6cc8', [[8, 11], [16, 7], [16, 16], [6, 16]]],
    ['#c4bbff', [[7, 1], [9, 0], [9, 9], [6, 6]]],
  ];
  for (const [color, points] of facets) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ox + points[0][0], oy + points[0][1]);
    for (const [x, y] of points.slice(1)) ctx.lineTo(ox + x, oy + y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#f2eeff';
  ctx.fillRect(ox + 6, oy + 3, 2, 1);
  ctx.fillRect(ox + 11, oy + 6, 1, 2);
}

const PAINTERS = {
  [TILE.GRASS_TOP]: paintGrassTop,
  [TILE.GRASS_SIDE]: paintGrassSide,
  [TILE.DIRT]: paintDirt,
  [TILE.STONE]: paintStone,
  [TILE.TIMBER_SIDE]: paintTimberSide,
  [TILE.TIMBER_TOP]: paintTimberTop,
  [TILE.LEAF]: paintLeaf,
  [TILE.STARITE_ORE]: paintStarite,
  [TILE.SKYGEM_CRYSTAL]: paintCrystal,
};

let atlasCanvas = null;

function buildAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PIXELS;
  canvas.height = ATLAS_PIXELS;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  speckleState = 0x5eed1234;
  for (const [slot, painter] of Object.entries(PAINTERS)) {
    const index = Number(slot);
    const ox = (index % ATLAS_COLUMNS) * TILE_PIXELS;
    const oy = Math.floor(index / ATLAS_COLUMNS) * TILE_PIXELS;
    painter(ctx, ox, oy);
  }
  return canvas;
}

/** The single pixel-art atlas every block face samples. */
export function createBlockAtlasTexture() {
  if (atlasCanvas === null) atlasCanvas = buildAtlasCanvas();
  const texture = new THREE.CanvasTexture(atlasCanvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** The top-left and bottom-right UV of one atlas tile, inset to keep neighbouring tiles out. */
export function atlasTileUvs(slot) {
  const column = slot % ATLAS_COLUMNS;
  const row = Math.floor(slot / ATLAS_COLUMNS);
  const inset = 0.25;
  return {
    u0: (column * TILE_PIXELS + inset) / ATLAS_PIXELS,
    u1: ((column + 1) * TILE_PIXELS - inset) / ATLAS_PIXELS,
    v0: 1 - ((row + 1) * TILE_PIXELS - inset) / ATLAS_PIXELS,
    v1: 1 - (row * TILE_PIXELS + inset) / ATLAS_PIXELS,
  };
}

/** A crisp little canvas of a block's side, for the hotbar. */
export function createBlockIcon(blockId) {
  if (atlasCanvas === null) atlasCanvas = buildAtlasCanvas();
  const slot = BLOCKS[blockId].tiles.side;
  const sourceX = (slot % ATLAS_COLUMNS) * TILE_PIXELS;
  const sourceY = Math.floor(slot / ATLAS_COLUMNS) * TILE_PIXELS;
  const canvas = document.createElement('canvas');
  canvas.width = 40;
  canvas.height = 40;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlasCanvas, sourceX, sourceY, TILE_PIXELS, TILE_PIXELS, 0, 0, 40, 40);
  return canvas;
}
