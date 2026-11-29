// Small block-coloured chips that fly out of a mined block. A short-lived burst of points each
// time, so nothing is left allocated when the dust settles.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCK } from './blocks.js';

const TINTS = {
  [BLOCK.GRASS]: 0x6ea85b,
  [BLOCK.DIRT]: 0x8a6443,
  [BLOCK.STONE]: 0x8b96a0,
  [BLOCK.TIMBER]: 0x9c6b40,
  [BLOCK.LEAF]: 0x4f9464,
  [BLOCK.STARITE_ORE]: 0x7ef4ff,
};
const GRAVITY = 16;
const LIFE = 0.8;
const CHIPS = 11;

export function createBlockParticles({ scene }) {
  const bursts = [];

  /** Throw a handful of chips out of the cell that was just mined. */
  function burst(blockId, x, y, z) {
    const positions = new Float32Array(CHIPS * 3);
    const velocities = [];
    for (let i = 0; i < CHIPS; i += 1) {
      positions[i * 3] = x + 0.5 + (Math.random() - 0.5) * 0.5;
      positions[i * 3 + 1] = y + 0.5 + (Math.random() - 0.5) * 0.5;
      positions[i * 3 + 2] = z + 0.5 + (Math.random() - 0.5) * 0.5;
      velocities.push({
        x: (Math.random() - 0.5) * 3.4,
        y: 1.4 + Math.random() * 2.6,
        z: (Math.random() - 0.5) * 3.4,
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: TINTS[blockId] ?? 0x8b96a0,
      size: 0.11,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    points.name = 'Block chips';
    points.frustumCulled = false;
    scene.add(points);
    bursts.push({ points, velocities, age: 0 });
  }

  function update(dt) {
    for (let index = bursts.length - 1; index >= 0; index -= 1) {
      const chipBurst = bursts[index];
      chipBurst.age += dt;
      const attribute = chipBurst.points.geometry.attributes.position;
      for (let i = 0; i < chipBurst.velocities.length; i += 1) {
        const velocity = chipBurst.velocities[i];
        velocity.y -= GRAVITY * dt;
        attribute.array[i * 3] += velocity.x * dt;
        attribute.array[i * 3 + 1] += velocity.y * dt;
        attribute.array[i * 3 + 2] += velocity.z * dt;
      }
      attribute.needsUpdate = true;
      chipBurst.points.material.opacity = Math.max(0, 1 - chipBurst.age / LIFE);
      if (chipBurst.age > LIFE) {
        scene.remove(chipBurst.points);
        chipBurst.points.geometry.dispose();
        chipBurst.points.material.dispose();
        bursts.splice(index, 1);
      }
    }
  }

  function reset() {
    for (const chipBurst of bursts) {
      scene.remove(chipBurst.points);
      chipBurst.points.geometry.dispose();
      chipBurst.points.material.dispose();
    }
    bursts.length = 0;
  }

  return { burst, update, reset, getCount: () => bursts.length };
}
