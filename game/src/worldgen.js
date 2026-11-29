// Generates Edgefall Isle: one floating main island with layered dirt and stone, trees and
// outcrops on top, five small shrine islets drifting around it, and one hidden islet below.
import { BLOCK } from './blocks.js';

const WORLD_WIDTH = 96;
const WORLD_HEIGHT = 56;
const WORLD_DEPTH = 96;
const SURFACE_Y = 26;
const ISLAND_MIN_X = 35;
const ISLAND_MAX_X = 61;
const ISLAND_MIN_Z = 35;
const ISLAND_MAX_Z = 61;

/** The five shrine islets, positioned 8 to 16 blocks clear of the main island's edge. */
const SHRINE_SITES = [
  { minX: 23, minZ: 50, size: 5, surfaceY: 28 },
  { minX: 68, minZ: 42, size: 4, surfaceY: 25 },
  { minX: 44, minZ: 75, size: 6, surfaceY: 29 },
  { minX: 48, minZ: 20, size: 4, surfaceY: 23 },
  { minX: 16, minZ: 28, size: 5, surfaceY: 26 },
];

/** A 3 by 3 pad below and off the main island's south-east corner. */
const HIDDEN_SITE = { minX: 64, minZ: 63, size: 3, surfaceY: 12 };

/** The box the main island occupies, which is all the crumbling island ever owns. */
const ISLAND_BOUNDS = {
  minX: ISLAND_MIN_X,
  maxX: ISLAND_MAX_X,
  minY: 0,
  maxY: WORLD_HEIGHT,
  minZ: ISLAND_MIN_Z,
  maxZ: ISLAND_MAX_Z,
};

/** Stable site records for the five shrine islets, reused from run to run. */
const SHRINE_SITE_RECORDS = SHRINE_SITES.map((site, shrineIndex) => ({
  ...site,
  x: site.minX,
  z: site.minZ,
  shrineIndex,
}));

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build the whole voxel world. Returns the grid, the spawn point, and notes on where each
 * shrine islet sits, for later sessions to hang ghost patterns and Skygems on.
 */
export function createIslandWorld(seed = 1) {
  let random = createSeededRandom(seed);
  const blocks = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT * WORLD_DEPTH);
  const index = (x, y, z) => (y * WORLD_DEPTH + z) * WORLD_WIDTH + x;
  const isInside = (x, y, z) =>
    x >= 0 && y >= 0 && z >= 0 && x < WORLD_WIDTH && y < WORLD_HEIGHT && z < WORLD_DEPTH;
  const getBlock = (x, y, z) => (isInside(x, y, z) ? blocks[index(x, y, z)] : BLOCK.AIR);
  const setBlock = (x, y, z, id) => {
    if (!isInside(x, y, z)) return false;
    blocks[index(x, y, z)] = id;
    return true;
  };
  const isSolid = (x, y, z) => getBlock(x, y, z) !== BLOCK.AIR;
  const setIfAir = (x, y, z, id) => {
    if (getBlock(x, y, z) === BLOCK.AIR) setBlock(x, y, z, id);
  };

  function fillLayer(y, minX, maxX, minZ, maxZ, id) {
    for (let x = minX; x < maxX; x += 1) {
      for (let z = minZ; z < maxZ; z += 1) setBlock(x, y, z, id);
    }
  }

  function buildMainIsland() {
    fillLayer(SURFACE_Y, ISLAND_MIN_X, ISLAND_MAX_X, ISLAND_MIN_Z, ISLAND_MAX_Z, BLOCK.GRASS);
    fillLayer(SURFACE_Y - 1, ISLAND_MIN_X, ISLAND_MAX_X, ISLAND_MIN_Z, ISLAND_MAX_Z, BLOCK.DIRT);
    fillLayer(SURFACE_Y - 2, ISLAND_MIN_X + 1, ISLAND_MAX_X - 1, ISLAND_MIN_Z + 1, ISLAND_MAX_Z - 1, BLOCK.DIRT);
    fillLayer(SURFACE_Y - 3, ISLAND_MIN_X + 2, ISLAND_MAX_X - 2, ISLAND_MIN_Z + 2, ISLAND_MAX_Z - 2, BLOCK.STONE);
    fillLayer(SURFACE_Y - 4, ISLAND_MIN_X + 5, ISLAND_MAX_X - 5, ISLAND_MIN_Z + 5, ISLAND_MAX_Z - 5, BLOCK.STONE);
    // A handful of Starite Ore buried in the two stone layers.
    const stoneCells = [];
    for (let x = ISLAND_MIN_X + 2; x < ISLAND_MAX_X - 2; x += 1) {
      for (let z = ISLAND_MIN_Z + 2; z < ISLAND_MAX_Z - 2; z += 1) stoneCells.push([x, z]);
    }
    for (let i = 0; i < 6; i += 1) {
      const [x, z] = stoneCells[Math.floor(random() * stoneCells.length)];
      const y = random() < 0.5 ? SURFACE_Y - 3 : SURFACE_Y - 4;
      if (getBlock(x, y, z) === BLOCK.STONE) setBlock(x, y, z, BLOCK.STARITE_ORE);
    }
  }

  function plantTree(x, z, trunkHeight) {
    for (let i = 1; i <= trunkHeight; i += 1) setBlock(x, SURFACE_Y + i, z, BLOCK.TIMBER);
    const crownY = SURFACE_Y + trunkHeight;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (dx === 0 && dz === 0) continue;
        setIfAir(x + dx, crownY, z + dz, BLOCK.LEAF);
      }
    }
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) setIfAir(x + dx, crownY + 1, z + dz, BLOCK.LEAF);
    }
    setIfAir(x, crownY + 2, z, BLOCK.LEAF);
  }

  function buildOutcrop(x, z) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        setBlock(x + dx, SURFACE_Y + 1, z + dz, BLOCK.STONE);
      }
    }
    setBlock(x, SURFACE_Y + 2, z, BLOCK.STONE);
    setBlock(x + 1, SURFACE_Y + 2, z, BLOCK.STONE);
  }

  function buildShrineIslet(site) {
    const { minX, minZ, size, surfaceY } = site;
    for (let dx = 0; dx < size; dx += 1) {
      for (let dz = 0; dz < size; dz += 1) {
        setBlock(minX + dx, surfaceY, minZ + dz, BLOCK.DIRT);
        setBlock(minX + dx, surfaceY - 1, minZ + dz, BLOCK.STONE);
      }
    }
    // A small stone pedestal in one corner, with a flat shrine ledge beside it.
    setBlock(minX, surfaceY + 1, minZ, BLOCK.STONE);
    setBlock(minX, surfaceY + 2, minZ, BLOCK.STONE);
    // One or two visible Starite Ore blocks flush with the pad.
    const oreCount = 1 + (random() < 0.5 ? 1 : 0);
    const spots = [
      [minX + size - 1, minZ + size - 1],
      [minX + size - 1, minZ],
      [minX, minZ + size - 1],
      [minX + Math.floor(size / 2), minZ + size - 1],
    ];
    for (let i = 0; i < oreCount; i += 1) {
      const [x, z] = spots[i % spots.length];
      setBlock(x, surfaceY, z, BLOCK.STARITE_ORE);
    }
  }

  function buildHiddenIslet() {
    const { minX, minZ, size, surfaceY } = HIDDEN_SITE;
    for (let dx = 0; dx < size; dx += 1) {
      for (let dz = 0; dz < size; dz += 1) {
        setBlock(minX + dx, surfaceY, minZ + dz, BLOCK.DIRT);
        setBlock(minX + dx, surfaceY - 1, minZ + dz, BLOCK.STONE);
      }
    }
    const pedestalX = minX + 1;
    const pedestalZ = minZ + 1;
    setBlock(pedestalX, surfaceY + 1, pedestalZ, BLOCK.STONE);
  }

  /** Fill the whole grid again from the same seed, for a fresh run without reloading the page. */
  function regenerate() {
    random = createSeededRandom(seed);
    blocks.fill(BLOCK.AIR);
    buildMainIsland();
    plantTree(40, 44, 5);
    plantTree(55, 53, 4);
    plantTree(43, 57, 3);
    buildOutcrop(56, 41);
    buildOutcrop(38, 52);
    SHRINE_SITE_RECORDS.forEach(buildShrineIslet);
    buildHiddenIslet();
  }

  regenerate();

  const spawn = { x: 48.5, y: SURFACE_Y + 1, z: 48.5 };
  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    depth: WORLD_DEPTH,
    surfaceY: SURFACE_Y,
    spawn,
    shrineSites: SHRINE_SITE_RECORDS,
    hiddenSite: { ...HIDDEN_SITE },
    islandBounds: { ...ISLAND_BOUNDS },
    regenerate,
    getBlock,
    setBlock,
    isSolid,
    isInside,
  };
}
