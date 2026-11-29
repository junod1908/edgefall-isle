// The five shrine build puzzles. Each shrine islet carries a small ghost pattern; a block of the
// kind named by a ghost position locks that position in with a sparkle, and a finished pattern
// cannot be taken apart again.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCK, BLOCKS } from './blocks.js';

/** A translucent tint for each kind a pattern can ask for. */
const GHOST_COLORS = {
  [BLOCK.GRASS]: 0x8fe07a,
  [BLOCK.DIRT]: 0xe0b07a,
  [BLOCK.STONE]: 0xdce6ee,
  [BLOCK.TIMBER]: 0xf0bc7a,
  [BLOCK.STARITE_ORE]: 0x7ef4ff,
};

/**
 * One shape per shrine islet, in local blocks: dx to the east, dz to the south, dy above the
 * pad. Every pattern is five to nine blocks and is built from blocks the player can carry.
 */
const SHAPES = [
  {
    name: 'Arch',
    cells: [
      { dx: 0, dy: 0, dz: 0, kind: BLOCK.STONE },
      { dx: 2, dy: 0, dz: 0, kind: BLOCK.STONE },
      { dx: 0, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 1, dy: 1, dz: 0, kind: BLOCK.TIMBER },
      { dx: 2, dy: 1, dz: 0, kind: BLOCK.STONE },
    ],
  },
  {
    name: 'Steps',
    cells: [
      { dx: 0, dy: 0, dz: 0, kind: BLOCK.DIRT },
      { dx: 1, dy: 0, dz: 0, kind: BLOCK.DIRT },
      { dx: 1, dy: 1, dz: 0, kind: BLOCK.GRASS },
      { dx: 2, dy: 0, dz: 0, kind: BLOCK.STONE },
      { dx: 2, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 2, dy: 2, dz: 0, kind: BLOCK.STONE },
    ],
  },
  {
    name: 'Gate',
    cells: [
      { dx: 0, dy: 0, dz: 0, kind: BLOCK.STONE },
      { dx: 0, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 2, dy: 0, dz: 0, kind: BLOCK.STONE },
      { dx: 2, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 0, dy: 2, dz: 0, kind: BLOCK.TIMBER },
      { dx: 1, dy: 2, dz: 0, kind: BLOCK.TIMBER },
      { dx: 2, dy: 2, dz: 0, kind: BLOCK.TIMBER },
    ],
  },
  {
    name: 'Crown',
    cells: [
      { dx: 0, dy: 0, dz: 0, kind: BLOCK.GRASS },
      { dx: 1, dy: 0, dz: 0, kind: BLOCK.DIRT },
      { dx: 2, dy: 0, dz: 0, kind: BLOCK.GRASS },
      { dx: 0, dy: 0, dz: 1, kind: BLOCK.DIRT },
      { dx: 2, dy: 0, dz: 1, kind: BLOCK.DIRT },
      { dx: 0, dy: 0, dz: 2, kind: BLOCK.GRASS },
      { dx: 1, dy: 0, dz: 2, kind: BLOCK.DIRT },
      { dx: 2, dy: 0, dz: 2, kind: BLOCK.GRASS },
    ],
  },
  {
    name: 'Spire',
    cells: [
      { dx: 0, dy: 0, dz: 0, kind: BLOCK.DIRT },
      { dx: 1, dy: 0, dz: 0, kind: BLOCK.DIRT },
      { dx: 2, dy: 0, dz: 0, kind: BLOCK.DIRT },
      { dx: 0, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 1, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 2, dy: 1, dz: 0, kind: BLOCK.STONE },
      { dx: 1, dy: 2, dz: 0, kind: BLOCK.STARITE_ORE },
    ],
  },
];

const ghostGeometry = new THREE.BoxGeometry(0.96, 0.96, 0.96);
const ghostEdges = new THREE.EdgesGeometry(ghostGeometry);
const lockRingGeometry = new THREE.RingGeometry(0.26, 0.4, 22);
lockRingGeometry.rotateX(-Math.PI / 2);
const ghostMaterials = new Map();
const outlineMaterials = new Map();

function ghostMaterial(kind) {
  if (!ghostMaterials.has(kind)) {
    ghostMaterials.set(kind, new THREE.MeshBasicMaterial({
      color: GHOST_COLORS[kind] ?? 0xffffff,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }));
    outlineMaterials.set(kind, new THREE.LineBasicMaterial({
      color: GHOST_COLORS[kind] ?? 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }));
  }
  return ghostMaterials.get(kind);
}

/** The pad-relative origin that centres a shape on its islet and clears the corner pedestal. */
function shapeOrigin(site, shape) {
  const width = Math.max(...shape.cells.map((cell) => cell.dx)) + 1;
  const depth = Math.max(...shape.cells.map((cell) => cell.dz)) + 1;
  return {
    x: site.minX + Math.max(1, Math.floor((site.size - width) / 2)),
    z: site.minZ + Math.max(0, Math.floor((site.size - depth) / 2)),
  };
}

/**
 * Create every shrine, its ghost pattern and the pad each pattern sits on. `onShrineComplete`
 * is called once a pattern's last position locks in.
 */
export function createShrines({ world, scene, sites, onShrineComplete, onPositionLocked }) {
  const shrines = [];
  const sparkles = [];
  const lockRings = [];
  let time = 0;

  function buildGhostGroup(positions) {
    const group = new THREE.Group();
    group.name = 'Shrine ghost pattern';
    for (const position of positions) {
      const ghost = new THREE.Mesh(ghostGeometry, ghostMaterial(position.kind));
      ghost.position.set(position.x + 0.5, position.y + 0.5, position.z + 0.5);
      ghost.renderOrder = 2;
      const outline = new THREE.LineSegments(ghostEdges, outlineMaterials.get(position.kind));
      outline.renderOrder = 2;
      ghost.add(outline);
      group.add(ghost);
      position.mesh = ghost;
    }
    return group;
  }

  for (const site of sites) {
    const shape = SHAPES[site.shrineIndex % SHAPES.length];
    const origin = shapeOrigin(site, shape);
    const positions = shape.cells.map((cell) => ({
      x: origin.x + cell.dx,
      y: site.surfaceY + 1 + cell.dy,
      z: origin.z + cell.dz,
      kind: cell.kind,
      name: BLOCKS[cell.kind].name,
      matched: false,
      mesh: null,
    }));
    const group = buildGhostGroup(positions);
    scene.add(group);
    const byKey = new Map(positions.map((position) => [`${position.x},${position.y},${position.z}`, position]));
    shrines.push({
      shrineIndex: site.shrineIndex,
      site,
      name: shape.name,
      positions,
      byKey,
      group,
      matched: 0,
      total: positions.length,
      complete: false,
      center: {
        x: origin.x + (Math.max(...shape.cells.map((c) => c.dx)) + 1) / 2,
        z: origin.z + (Math.max(...shape.cells.map((c) => c.dz)) + 1) / 2,
      },
    });
  }

  const lockedCells = new Map();

  function spawnSparkle(position, count = 16, color = 0xfff2c9) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = position.x + 0.5 + (Math.random() - 0.5) * 0.5;
      positions[i * 3 + 1] = position.y + 0.5 + (Math.random() - 0.5) * 0.5;
      positions[i * 3 + 2] = position.z + 0.5 + (Math.random() - 0.5) * 0.5;
      velocities.push({
        x: (Math.random() - 0.5) * 2.6,
        y: 1.1 + Math.random() * 2.4,
        z: (Math.random() - 0.5) * 2.6,
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color,
      size: 0.11,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.name = 'Shrine sparkle';
    points.frustumCulled = false;
    scene.add(points);
    sparkles.push({ points, velocities, age: 0 });
  }

  /** A flat gold ring that springs out of a block as its ghost position locks in. */
  function spawnLockRing(position, reach = 1) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffe9a8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(lockRingGeometry, material);
    ring.position.set(position.x + 0.5, position.y + 0.56, position.z + 0.5);
    ring.scale.setScalar(0.5);
    ring.renderOrder = 3;
    scene.add(ring);
    lockRings.push({ ring, age: 0, reach: 1.5 * reach });
  }

  function updateLockRings(dt) {
    for (let index = lockRings.length - 1; index >= 0; index -= 1) {
      const halo = lockRings[index];
      halo.age += dt;
      const progress = Math.min(1, halo.age / 0.55);
      halo.ring.scale.setScalar(0.5 + halo.reach * progress);
      halo.ring.material.opacity = 0.9 * (1 - progress);
      if (progress >= 1) {
        scene.remove(halo.ring);
        halo.ring.material.dispose();
        lockRings.splice(index, 1);
      }
    }
  }

  function updateSparkles(dt) {
    for (let index = sparkles.length - 1; index >= 0; index -= 1) {
      const burst = sparkles[index];
      burst.age += dt;
      const attribute = burst.points.geometry.attributes.position;
      for (let i = 0; i < burst.velocities.length; i += 1) {
        const velocity = burst.velocities[i];
        velocity.y -= 5.5 * dt;
        attribute.array[i * 3] += velocity.x * dt;
        attribute.array[i * 3 + 1] += velocity.y * dt;
        attribute.array[i * 3 + 2] += velocity.z * dt;
      }
      attribute.needsUpdate = true;
      burst.points.material.opacity = Math.max(0, 1 - burst.age / 0.75);
      if (burst.age > 0.75) {
        scene.remove(burst.points);
        burst.points.geometry.dispose();
        burst.points.material.dispose();
        sparkles.splice(index, 1);
      }
    }
  }

  /** Call after a placed block lands. Returns the shrine whose ghost position it filled, if any. */
  function onBlockPlaced(x, y, z, blockId) {
    const key = `${x},${y},${z}`;
    for (const shrine of shrines) {
      const position = shrine.byKey.get(key);
      if (position === undefined || position.matched) continue;
      if (position.kind !== blockId) return null;
      position.matched = true;
      position.mesh.visible = false;
      shrine.matched += 1;
      lockedCells.set(key, shrine);
      spawnSparkle(position);
      spawnLockRing(position);
      if (onPositionLocked) onPositionLocked(position, shrine);
      if (shrine.matched === shrine.total && !shrine.complete) {
        shrine.complete = true;
        for (const locked of shrine.positions) spawnLockRing(locked, 1.6);
        spawnSparkle(
          { x: shrine.center.x - 0.5, y: shrine.site.surfaceY + 1.1, z: shrine.center.z - 0.5 },
          34,
          0xffd76a,
        );
        if (onShrineComplete) onShrineComplete(shrine);
      }
      return shrine;
    }
    return null;
  }

  function isLocked(x, y, z) {
    return lockedCells.has(`${x},${y},${z}`);
  }

  /** The shrine nearest the player, with the count the HUD wants. */
  function nearestState(playerPosition) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const shrine of shrines) {
      const distance = Math.hypot(playerPosition.x - shrine.center.x, playerPosition.z - shrine.center.z);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = shrine;
      }
    }
    if (nearest === null) return null;
    return {
      index: nearest.shrineIndex,
      name: nearest.name,
      matched: nearest.matched,
      total: nearest.total,
      complete: nearest.complete,
      distance: Math.round(nearestDistance * 10) / 10,
    };
  }

  function update(dt) {
    time += dt;
    // Bright sky behind an islet washes a faint ghost out, so the pattern stays clearly readable.
    const pulse = 0.34 + 0.1 * Math.sin(time * 2.1);
    for (const material of ghostMaterials.values()) material.opacity = pulse;
    for (const shrine of shrines) {
      for (const position of shrine.positions) {
        if (position.matched) {
          position.mesh.visible = false;
          continue;
        }
        // A wrong block leaves the ghost showing through, so the needed kind stays readable.
        const present = world.getBlock(position.x, position.y, position.z);
        position.mesh.visible = present !== position.kind;
      }
    }
    updateSparkles(dt);
    updateLockRings(dt);
  }

  function reset() {
    for (const shrine of shrines) {
      shrine.matched = 0;
      shrine.complete = false;
      for (const position of shrine.positions) {
        position.matched = false;
        position.mesh.visible = true;
      }
    }
    lockedCells.clear();
    for (const burst of sparkles) {
      scene.remove(burst.points);
      burst.points.geometry.dispose();
      burst.points.material.dispose();
    }
    sparkles.length = 0;
    for (const halo of lockRings) {
      scene.remove(halo.ring);
      halo.ring.material.dispose();
    }
    lockRings.length = 0;
  }

  return {
    update,
    reset,
    onBlockPlaced,
    isLocked,
    nearestState,
    getState: () => shrines.map((shrine) => ({
      index: shrine.shrineIndex,
      name: shrine.name,
      matched: shrine.matched,
      total: shrine.total,
      complete: shrine.complete,
      positions: shrine.positions.map((position) => ({
        x: position.x,
        y: position.y,
        z: position.z,
        kind: position.kind,
        matched: position.matched,
        ghostVisible: position.mesh.visible,
      })),
    })),
  };
}
