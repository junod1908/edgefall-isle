// The player's body and eyes: pointer-lock mouse look, WASD walking, gravity, a space-bar
// jump, and box collision against every solid voxel.
import * as THREE from '../vendor/three.module.min.js';

const EYE_HEIGHT = 1.62;
const BODY_HEIGHT = 1.8;
const BODY_RADIUS = 0.32;
const WALK_SPEED = 5.2;
const JUMP_SPEED = 8.2;
const GRAVITY = 26;
const MOUSE_SENSITIVITY = 0.0022;
const MAX_PITCH = Math.PI / 2 - 0.02;
const VOID_Y = -12;

/** Half-open box overlap between the player's body and one voxel. */
function bodyTouchesBlock(minX, maxX, minY, maxY, minZ, maxZ, bx, by, bz) {
  return maxX > bx && minX < bx + 1 && maxY > by && minY < by + 1 && maxZ > bz && minZ < bz + 1;
}

/**
 * Create the player, listening for the keyboard and for mouse movement while the pointer is
 * locked. `onFall` is called when the player drops off the isle into the clouds.
 */
export function createPlayer({ camera, world, spawn, canvas, onFall }) {
  const position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
  const velocity = new THREE.Vector3();
  const heldKeys = new Set();
  let yaw = 0;
  let pitch = -0.34;
  let grounded = false;
  let jumpQueued = false;
  let pointerLocked = false;

  function bodyCollides(x, y, z) {
    const minX = x - BODY_RADIUS;
    const maxX = x + BODY_RADIUS;
    const minY = y;
    const maxY = y + BODY_HEIGHT;
    const minZ = z - BODY_RADIUS;
    const maxZ = z + BODY_RADIUS;
    for (let bx = Math.floor(minX); bx <= Math.floor(maxX); bx += 1) {
      for (let by = Math.floor(minY); by <= Math.floor(maxY); by += 1) {
        for (let bz = Math.floor(minZ); bz <= Math.floor(maxZ); bz += 1) {
          if (!world.isSolid(bx, by, bz)) continue;
          if (bodyTouchesBlock(minX, maxX, minY, maxY, minZ, maxZ, bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  function respawn() {
    position.set(spawn.x, spawn.y, spawn.z);
    velocity.set(0, 0, 0);
    grounded = false;
  }

  /** Put the player's feet at a point, facing a given way. Used when a run starts over. */
  function teleport(x, y, z, nextYaw = yaw, nextPitch = pitch) {
    position.set(x, y, z);
    velocity.set(0, 0, 0);
    yaw = nextYaw;
    pitch = nextPitch;
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.position.set(position.x, position.y + EYE_HEIGHT, position.z);
  }

  function requestPointerLock() {
    if (canvas && canvas.requestPointerLock) canvas.requestPointerLock();
  }

  function handleKeyDown(event) {
    if (!pointerLocked) return;
    heldKeys.add(event.code);
    if (event.code === 'Space') {
      if (!event.repeat) jumpQueued = true;
      event.preventDefault();
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function handleKeyUp(event) {
    heldKeys.delete(event.code);
  }

  function handleMouseMove(event) {
    if (!pointerLocked) return;
    yaw -= event.movementX * MOUSE_SENSITIVITY;
    pitch -= event.movementY * MOUSE_SENSITIVITY;
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
  }

  function handlePointerLockChange() {
    pointerLocked = document.pointerLockElement !== null;
    if (!pointerLocked) {
      heldKeys.clear();
      jumpQueued = false;
    }
  }

  /** One fixed simulation step: walk, fall, land and jump. */
  function update(dt) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.position.set(position.x, position.y + EYE_HEIGHT, position.z);

    const forwardInput = (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0) - (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0);
    const sideInput = (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) - (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);

    let wishX = -Math.sin(yaw) * forwardInput + Math.cos(yaw) * sideInput;
    let wishZ = -Math.cos(yaw) * forwardInput - Math.sin(yaw) * sideInput;
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 0) {
      wishX = (wishX / wishLength) * WALK_SPEED;
      wishZ = (wishZ / wishLength) * WALK_SPEED;
    }
    velocity.x = wishX;
    velocity.z = wishZ;
    velocity.y -= GRAVITY * dt;
    if (jumpQueued) {
      if (grounded) velocity.y = JUMP_SPEED;
      jumpQueued = false;
    }

    position.x += velocity.x * dt;
    if (bodyCollides(position.x, position.y, position.z)) {
      position.x -= velocity.x * dt;
      velocity.x = 0;
    }
    position.z += velocity.z * dt;
    if (bodyCollides(position.x, position.y, position.z)) {
      position.z -= velocity.z * dt;
      velocity.z = 0;
    }
    const previousY = position.y;
    position.y += velocity.y * dt;
    if (bodyCollides(position.x, position.y, position.z)) {
      position.y = previousY;
      if (velocity.y < 0) grounded = true;
      velocity.y = 0;
    } else {
      grounded = false;
    }

    if (position.y < VOID_Y) {
      respawn();
      if (onFall) onFall();
    }
  }

  /** True when a block cell would overlap the player's body, so a block is never placed inside them. */
  function overlaysBlock(x, y, z) {
    return bodyTouchesBlock(
      position.x - BODY_RADIUS,
      position.x + BODY_RADIUS,
      position.y,
      position.y + BODY_HEIGHT,
      position.z - BODY_RADIUS,
      position.z + BODY_RADIUS,
      x,
      y,
      z,
    );
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('pointerlockchange', handlePointerLockChange);

  return {
    update,
    requestPointerLock,
    respawn,
    teleport,
    overlaysBlock,
    isPointerLocked: () => pointerLocked,
    getPosition: () => position,
    getCamera: () => camera,
  };
}
