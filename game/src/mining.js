// Mining and building. A voxel ray from the centre of the screen finds the aimed block; holding
// the left button wears it down for its mining time and adds it to the inventory, and a right
// click sets the selected carried block against the face that was hit.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCK, BLOCKS, PLACEABLE_BLOCKS } from './blocks.js';

const REACH = 6;
const AIM = new THREE.Vector3();
const DIRECTION = new THREE.Vector3();

/**
 * Walk the voxel grid along a ray, one cell boundary at a time, and return the first solid cell
 * and the normal of the face entered. Null when nothing is solid within `maxDistance`.
 */
export function raycastVoxel(world, origin, direction, maxDistance) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const dx = direction.x;
  const dy = direction.y;
  const dz = direction.z;
  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
  const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dx);
  const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dy);
  const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dz);
  let maxX = stepX === 0 ? Infinity : stepX > 0 ? (x + 1 - origin.x) / dx : (x - origin.x) / dx;
  let maxY = stepY === 0 ? Infinity : stepY > 0 ? (y + 1 - origin.y) / dy : (y - origin.y) / dy;
  let maxZ = stepZ === 0 ? Infinity : stepZ > 0 ? (z + 1 - origin.z) / dz : (z - origin.z) / dz;

  if (world.isSolid(x, y, z)) return { x, y, z, nx: 0, ny: 0, nz: 0 };

  let distance = 0;
  while (distance <= maxDistance) {
    if (maxX <= maxY && maxX <= maxZ) {
      x += stepX;
      distance = maxX;
      maxX += deltaX;
      if (world.isSolid(x, y, z)) return { x, y, z, nx: -stepX, ny: 0, nz: 0 };
    } else if (maxY <= maxZ) {
      y += stepY;
      distance = maxY;
      maxY += deltaY;
      if (world.isSolid(x, y, z)) return { x, y, z, nx: 0, ny: -stepY, nz: 0 };
    } else {
      z += stepZ;
      distance = maxZ;
      maxZ += deltaZ;
      if (world.isSolid(x, y, z)) return { x, y, z, nx: 0, ny: 0, nz: -stepZ };
    }
  }
  return null;
}

/**
 * Wire up both mouse buttons, the wheel and the number keys, and keep the inventory in step with
 * the world. `onWorldChange` is called after any block changes so the terrain can be rebuilt.
 */
const STARTING_COUNTS = { [BLOCK.GRASS]: 6, [BLOCK.DIRT]: 8, [BLOCK.STONE]: 8, [BLOCK.TIMBER]: 4, [BLOCK.STARITE_ORE]: 0 };

export function createBlockInteraction({ world, scene, camera, player, shrine, onWorldChange, onBlockBroken, onBlockPlaced, onLockedBlock }) {
  const counts = { ...STARTING_COUNTS };
  let selectedIndex = 0;
  let mining = false;
  let mineX = -1;
  let mineY = -1;
  let mineZ = -1;
  let mineElapsed = 0;

  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: 0xfff2c9, transparent: true, opacity: 0.85 }),
  );
  highlight.visible = false;
  highlight.renderOrder = 2;
  scene.add(highlight);

  const selectedBlock = () => PLACEABLE_BLOCKS[selectedIndex];

  function breakBlock(x, y, z) {
    const blockId = world.getBlock(x, y, z);
    if (blockId === BLOCK.AIR || blockId === BLOCK.SKYGEM_CRYSTAL) return false;
    if (shrine && shrine.isLocked(x, y, z)) {
      if (onLockedBlock) onLockedBlock(x, y, z);
      return false;
    }
    world.setBlock(x, y, z, BLOCK.AIR);
    counts[blockId] = (counts[blockId] ?? 0) + 1;
    onWorldChange();
    if (onBlockBroken) onBlockBroken(blockId, x, y, z);
    return true;
  }

  /** Put the selected block into a cell, obeying the same rules as a right-click placement. */
  function placeBlockAt(x, y, z) {
    if (!world.isInside(x, y, z) || world.getBlock(x, y, z) !== BLOCK.AIR) return false;
    const blockId = selectedBlock();
    if ((counts[blockId] ?? 0) <= 0) return false;
    if (player.overlaysBlock(x, y, z)) return false;
    world.setBlock(x, y, z, blockId);
    counts[blockId] -= 1;
    onWorldChange();
    const matchedShrine = shrine ? shrine.onBlockPlaced(x, y, z, blockId) : null;
    if (onBlockPlaced) onBlockPlaced(blockId, x, y, z, matchedShrine);
    return true;
  }

  function tryPlaceBlock() {
    camera.getWorldDirection(DIRECTION);
    const hit = raycastVoxel(world, camera.position, DIRECTION, REACH);
    if (hit === null) return false;
    if (hit.nx === 0 && hit.ny === 0 && hit.nz === 0) return false;
    return placeBlockAt(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz);
  }

  function handleMouseDown(event) {
    if (!player.isPointerLocked()) return;
    if (event.button === 0) {
      mining = true;
      mineX = -1;
      mineElapsed = 0;
    } else if (event.button === 2) {
      event.preventDefault();
      tryPlaceBlock();
    }
  }

  function handleMouseUp(event) {
    if (event.button === 0) {
      mining = false;
      mineElapsed = 0;
    }
  }

  function handleContextMenu(event) {
    if (player.isPointerLocked()) event.preventDefault();
  }

  function handleKeyDown(event) {
    if (!player.isPointerLocked()) return;
    const slot = Number.parseInt(event.key, 10);
    if (Number.isInteger(slot) && slot >= 1 && slot <= PLACEABLE_BLOCKS.length) selectedIndex = slot - 1;
  }

  function handleWheel(event) {
    if (!player.isPointerLocked()) return;
    event.preventDefault();
    const direction = event.deltaY > 0 ? 1 : -1;
    selectedIndex = (selectedIndex + direction + PLACEABLE_BLOCKS.length) % PLACEABLE_BLOCKS.length;
  }

  // Escaping to the pause card must not leave the pickaxe swinging when play resumes.
  function handlePointerLockChange() {
    if (!player.isPointerLocked()) {
      mining = false;
      mineElapsed = 0;
    }
  }

  window.addEventListener('mousedown', handleMouseDown);
  window.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('pointerlockchange', handlePointerLockChange);
  window.addEventListener('contextmenu', handleContextMenu);
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('wheel', handleWheel, { passive: false });

  /** One fixed step: aim, wear down the aimed block, and finish it when its time is up. */
  function update(dt) {
    camera.getWorldDirection(DIRECTION);
    const hit = raycastVoxel(world, camera.position, DIRECTION, REACH);
    let aimedBlock = null;

    if (hit === null) {
      highlight.visible = false;
      mineX = -1;
      mineElapsed = 0;
    } else {
      const blockId = world.getBlock(hit.x, hit.y, hit.z);
      aimedBlock = { blockId, name: BLOCKS[blockId].name, x: hit.x, y: hit.y, z: hit.z };
      highlight.visible = true;
      highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      highlight.material.color.setHex(blockId === BLOCK.SKYGEM_CRYSTAL ? 0xc4b8ff : 0xfff2c9);
    }

    if (!mining || aimedBlock === null || aimedBlock.blockId === BLOCK.SKYGEM_CRYSTAL) {
      if (!mining) mineElapsed = 0;
      return aimedBlock;
    }

    if (hit.x !== mineX || hit.y !== mineY || hit.z !== mineZ) {
      mineX = hit.x;
      mineY = hit.y;
      mineZ = hit.z;
      mineElapsed = 0;
    }
    const miningTime = BLOCKS[aimedBlock.blockId].mineSeconds;
    if (miningTime <= 0) {
      breakBlock(hit.x, hit.y, hit.z);
      mineX = -1;
      mineElapsed = 0;
      return null;
    }
    mineElapsed += dt;
    if (mineElapsed >= miningTime) {
      breakBlock(hit.x, hit.y, hit.z);
      mineX = -1;
      mineElapsed = 0;
      return null;
    }
    return aimedBlock;
  }

  /** What the HUD needs: the aim, the wear on the aimed block, and the carried counts. */
  function getHudState() {
    let aimedName = null;
    let aimedBlockId = BLOCK.AIR;
    let duration = 0;
    camera.getWorldDirection(AIM);
    const hit = raycastVoxel(world, camera.position, AIM, REACH);
    if (hit !== null) {
      aimedBlockId = world.getBlock(hit.x, hit.y, hit.z);
      aimedName = BLOCKS[aimedBlockId].name;
      duration = BLOCKS[aimedBlockId].mineSeconds;
    }
    const progress = aimedBlockId !== BLOCK.AIR && Number.isFinite(duration) && duration > 0 ? Math.min(1, mineElapsed / duration) : 0;
    return {
      aimedName,
      aimedBlockId,
      progress,
      counts,
      selectedIndex,
      selectedBlockId: selectedBlock(),
    };
  }

  function resetInventory() {
    for (const blockId of PLACEABLE_BLOCKS) counts[blockId] = STARTING_COUNTS[blockId];
    selectedIndex = 0;
    mining = false;
    mineElapsed = 0;
  }

  /** Break whatever the screen centre points at, for the debug harness and for instant tools. */
  function breakAimed() {
    camera.getWorldDirection(AIM);
    const hit = raycastVoxel(world, camera.position, AIM, REACH);
    if (hit === null) return false;
    return breakBlock(hit.x, hit.y, hit.z);
  }

  return {
    update,
    getHudState,
    tryPlaceBlock,
    placeBlockAt,
    breakAimed,
    breakBlock,
    resetInventory,
    setSelectedIndex: (index) => {
      selectedIndex = Math.max(0, Math.min(PLACEABLE_BLOCKS.length - 1, index));
    },
  };
}
