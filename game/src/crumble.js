// The island's slow collapse. A countdown runs down; when it reaches zero the current outer ring
// of island blocks shakes and flashes red for three seconds, then tears loose and falls into the
// void. Integrity is the share of the island's original blocks that are still in place.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCK } from './blocks.js';

/** Seconds between rings, by how many Skygems have been collected. The last gem ends the crumble. */
export const CRUMBLE_INTERVALS = [14, 12, 10, 9, 8];
const WARNING_SECONDS = 3;
const FALL_GRAVITY = 19;
const FALL_COLORS = {
  [BLOCK.GRASS]: 0x6ea85b,
  [BLOCK.DIRT]: 0x8a6443,
  [BLOCK.STONE]: 0x8b96a0,
  [BLOCK.TIMBER]: 0x9c6b40,
  [BLOCK.LEAF]: 0x4f9464,
  [BLOCK.STARITE_ORE]: 0x5fa9b3,
  [BLOCK.SKYGEM_CRYSTAL]: 0x8d80da,
};

const cubeGeometry = new THREE.BoxGeometry(0.96, 0.96, 0.96);
const warningGeometry = new THREE.BoxGeometry(1.05, 1.05, 1.05);
const scratch = new THREE.Object3D();
const scratchColor = new THREE.Color();
const warningWarm = new THREE.Color(0xffc14d);

const columnKey = (x, z) => x * 4096 + z;
const cellKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Create the crumbling island. `bounds` is the box the main island was generated in, so bridges
 * and shrine islets are never eaten. Callbacks: `onTerrainChanged` after blocks are removed,
 * `onWarning` when a ring starts shaking, `onRingDetached` with how many blocks fell, and
 * `onComplete` when no island blocks are left.
 */
export function createCrumble({ world, scene, bounds, onTerrainChanged, onWarning, onRingDetached, onComplete }) {
  const originals = [];
  const falling = [];
  let warningMesh = null;
  let warningBlocks = [];
  let warningLeft = 0;
  let interval = CRUMBLE_INTERVALS[0];
  let gemCount = 0;
  let timeLeft = interval;
  let phase = 'countdown';
  let stopped = false;
  let lastRingSize = 0;

  function captureOriginals() {
    originals.length = 0;
    for (let y = bounds.minY; y < bounds.maxY; y += 1) {
      for (let z = bounds.minZ; z < bounds.maxZ; z += 1) {
        for (let x = bounds.minX; x < bounds.maxX; x += 1) {
          if (world.getBlock(x, y, z) !== BLOCK.AIR) originals.push({ x, y, z });
        }
      }
    }
  }

  /** The columns of the island that still hold at least one original block. */
  function footprint() {
    const columns = new Map();
    for (const block of originals) {
      if (world.getBlock(block.x, block.y, block.z) === BLOCK.AIR) continue;
      const key = columnKey(block.x, block.z);
      if (!columns.has(key)) columns.set(key, { x: block.x, z: block.z });
    }
    return columns;
  }

  /** The perimeter cells of the footprint's bounding box: one ring, peeled off per cycle. */
  function outerRing(columns) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const { x, z } of columns.values()) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const ring = new Set();
    for (const { x, z } of columns.values()) {
      if (x === minX || x === maxX || z === minZ || z === maxZ) ring.add(columnKey(x, z));
    }
    return ring;
  }

  function integrity() {
    if (originals.length === 0) return 0;
    let present = 0;
    for (const block of originals) {
      if (world.getBlock(block.x, block.y, block.z) !== BLOCK.AIR) present += 1;
    }
    return (present / originals.length) * 100;
  }

  function clearWarningMesh() {
    if (warningMesh === null) return;
    scene.remove(warningMesh);
    warningMesh.material.dispose();
    warningMesh = null;
    warningBlocks = [];
  }

  function beginWarning() {
    const columns = footprint();
    if (columns.size === 0) {
      complete();
      return;
    }
    const ring = outerRing(columns);
    warningBlocks = [];
    for (const block of originals) {
      if (!ring.has(columnKey(block.x, block.z))) continue;
      if (world.getBlock(block.x, block.y, block.z) === BLOCK.AIR) continue;
      warningBlocks.push(block);
    }
    if (warningBlocks.length === 0) {
      // The perimeter is all holes; nothing to warn about, so let the next countdown try again.
      timeLeft = interval;
      return;
    }

    warningMesh = new THREE.InstancedMesh(
      warningGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false }),
      warningBlocks.length,
    );
    warningMesh.name = 'Crumbling ring warning';
    warningMesh.renderOrder = 3;
    warningMesh.frustumCulled = false;
    for (let i = 0; i < warningBlocks.length; i += 1) {
      const block = warningBlocks[i];
      scratch.position.set(block.x + 0.5, block.y + 0.5, block.z + 0.5);
      scratch.rotation.set(0, 0, 0);
      scratch.updateMatrix();
      warningMesh.setMatrixAt(i, scratch.matrix);
      warningMesh.setColorAt(i, scratchColor.setHex(0xff4d3d));
    }
    scene.add(warningMesh);
    phase = 'warning';
    warningLeft = WARNING_SECONDS;
    if (onWarning) onWarning(warningBlocks.length);
  }

  function animateWarning() {
    if (warningMesh === null) return;
    const elapsed = WARNING_SECONDS - warningLeft;
    const flash = 0.5 + 0.5 * Math.sin(elapsed * 17);
    scratchColor.setHex(0xff4d3d).lerp(warningWarm, flash);
    for (let i = 0; i < warningBlocks.length; i += 1) {
      const block = warningBlocks[i];
      const shake = 0.055;
      scratch.position.set(
        block.x + 0.5 + Math.sin(elapsed * 41 + i * 1.7) * shake,
        block.y + 0.5 + Math.sin(elapsed * 33 + i * 2.3) * shake * 0.6,
        block.z + 0.5 + Math.cos(elapsed * 37 + i) * shake,
      );
      scratch.rotation.set(Math.sin(elapsed * 29 + i) * 0.04, 0, Math.cos(elapsed * 25 + i) * 0.04);
      scratch.updateMatrix();
      warningMesh.setMatrixAt(i, scratch.matrix);
      warningMesh.setColorAt(i, scratchColor);
    }
    warningMesh.instanceMatrix.needsUpdate = true;
    if (warningMesh.instanceColor) warningMesh.instanceColor.needsUpdate = true;
  }

  function spawnFalling(blocks) {
    const mesh = new THREE.InstancedMesh(
      cubeGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      blocks.length,
    );
    mesh.name = 'Falling island blocks';
    mesh.frustumCulled = false;
    const bodies = [];
    for (let i = 0; i < blocks.length; i += 1) {
      const block = blocks[i];
      mesh.setColorAt(i, scratchColor.setHex(FALL_COLORS[block.id] ?? 0x8b96a0));
      bodies.push({
        x: block.x + 0.5,
        y: block.y + 0.5,
        z: block.z + 0.5,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -1 - Math.random() * 2.5,
        vz: (Math.random() - 0.5) * 1.6,
        rx: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        spinX: (Math.random() - 0.5) * 2.4,
        spinZ: (Math.random() - 0.5) * 2.4,
        age: 0,
      });
    }
    scene.add(mesh);
    falling.push({ mesh, bodies, age: 0 });
  }

  function detachRing() {
    const fallingBlocks = [];
    for (const block of warningBlocks) {
      const id = world.getBlock(block.x, block.y, block.z);
      if (id === BLOCK.AIR) continue;
      world.setBlock(block.x, block.y, block.z, BLOCK.AIR);
      fallingBlocks.push({ id, x: block.x, y: block.y, z: block.z });
    }
    lastRingSize = fallingBlocks.length;
    clearWarningMesh();
    if (fallingBlocks.length > 0) {
      spawnFalling(fallingBlocks);
      if (onTerrainChanged) onTerrainChanged();
    }
    phase = 'countdown';
    timeLeft = interval;
    if (onRingDetached) onRingDetached(fallingBlocks.length);
    if (footprint().size === 0) complete();
  }

  function updateFalling(dt) {
    for (let batchIndex = falling.length - 1; batchIndex >= 0; batchIndex -= 1) {
      const batch = falling[batchIndex];
      batch.age += dt;
      let meshDirty = false;
      for (let i = 0; i < batch.bodies.length; i += 1) {
        const body = batch.bodies[i];
        body.age += dt;
        body.vy -= FALL_GRAVITY * dt;
        body.x += body.vx * dt;
        body.y += body.vy * dt;
        body.z += body.vz * dt;
        body.rx += body.spinX * dt;
        body.rz += body.spinZ * dt;
        scratch.position.set(body.x, body.y, body.z);
        scratch.rotation.set(body.rx, 0, body.rz);
        scratch.updateMatrix();
        batch.mesh.setMatrixAt(i, scratch.matrix);
        meshDirty = true;
      }
      if (meshDirty) batch.mesh.instanceMatrix.needsUpdate = true;
      if (batch.age > 3.6) {
        scene.remove(batch.mesh);
        batch.mesh.material.dispose();
        falling.splice(batchIndex, 1);
      }
    }
  }

  function complete() {
    if (stopped) return;
    stopped = true;
    phase = 'stopped';
    clearWarningMesh();
    if (onComplete) onComplete();
  }

  /** Stop the clock for good, as when the last Skygem lifts the isle's curse. */
  function stop() {
    stopped = true;
    phase = 'stopped';
    clearWarningMesh();
  }

  function setGemCount(count) {
    gemCount = Math.max(0, Math.min(CRUMBLE_INTERVALS.length, count));
    interval = CRUMBLE_INTERVALS[Math.min(gemCount, CRUMBLE_INTERVALS.length - 1)];
    if (phase === 'countdown') timeLeft = Math.min(timeLeft, interval);
  }

  function update(dt) {
    if (stopped) {
      updateFalling(dt);
      return;
    }
    if (phase === 'countdown') {
      timeLeft -= dt;
      if (timeLeft <= 0) beginWarning();
    } else if (phase === 'warning') {
      warningLeft -= dt;
      animateWarning();
      if (warningLeft <= 0) detachRing();
    }
    updateFalling(dt);
  }

  function reset() {
    stopped = false;
    phase = 'countdown';
    gemCount = 0;
    interval = CRUMBLE_INTERVALS[0];
    timeLeft = interval;
    warningLeft = 0;
    lastRingSize = 0;
    clearWarningMesh();
    for (const batch of falling) {
      scene.remove(batch.mesh);
      batch.mesh.material.dispose();
    }
    falling.length = 0;
    captureOriginals();
  }

  captureOriginals();

  return {
    update,
    reset,
    stop,
    setGemCount,
    getIntegrity: integrity,
    getState: () => ({
      phase,
      stopped,
      warning: phase === 'warning',
      secondsLeft: phase === 'countdown' ? Math.max(0, timeLeft) : 0,
      warningSecondsLeft: phase === 'warning' ? Math.max(0, warningLeft) : 0,
      interval,
      gems: gemCount,
      integrity: Math.round(integrity() * 10) / 10,
      lastRingSize,
      ringBlocks: warningBlocks.length,
    }),
  };
}
