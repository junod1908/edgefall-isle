// Boots Edgefall Isle: builds the sky, the floating world and the HUD, starts play on a click,
// and runs one fixed-step simulation with a render every frame.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCK, PLACEABLE_BLOCKS, createBlockIcon } from './blocks.js';
import { createCrumble } from './crumble.js';
import { createGems } from './gems.js';
import { createTerrainMesh, rebuildTerrainMesh } from './mesher.js';
import { createBlockInteraction } from './mining.js';
import { createPlayer } from './player.js';
import { createShrines } from './shrines.js';
import { createIslandWorld } from './worldgen.js';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 1000000);

const canvas = document.getElementById('game');
const titleScreen = document.getElementById('title-screen');
const titleHeading = document.getElementById('title-heading');
const titleMessage = document.getElementById('title-message');
const playButton = document.getElementById('play-button');
const hudElement = document.getElementById('hud');
const hotbarElement = document.getElementById('hotbar');
const aimLabel = document.getElementById('aim-label');
const mineMeter = document.getElementById('mine-meter');
const mineFill = document.getElementById('mine-fill');
const toastElement = document.getElementById('toast');
const endScreen = document.getElementById('end-screen');
const endEyebrow = document.getElementById('end-eyebrow');
const endHeading = document.getElementById('end-heading');
const endMessage = document.getElementById('end-message');
const endGems = document.getElementById('end-gems');
const endScore = document.getElementById('end-score');
const endBest = document.getElementById('end-best');
const restartButton = document.getElementById('restart-button');

// ---- renderer, camera, sky --------------------------------------------------

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf0c9a4, 85, 250);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 700);
camera.rotation.order = 'YXZ';

function createSkyDome() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color(0x2f6f86) },
      horizonColor: { value: new THREE.Color(0xf4c9a2) },
    },
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 skyDirection;
      void main() {
        float height = normalize(skyDirection).y;
        float blend = smoothstep(-0.06, 0.62, height);
        gl_FragColor = vec4(mix(horizonColor, topColor, blend), 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(340, 32, 18), material);
  dome.name = 'Sky dome';
  dome.frustumCulled = false;
  scene.add(dome);
}

function createSunSprite() {
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 128;
  sunCanvas.height = 128;
  const ctx = sunCanvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255, 251, 231, 1)');
  glow.addColorStop(0.22, 'rgba(255, 238, 190, 0.9)');
  glow.addColorStop(0.55, 'rgba(255, 210, 148, 0.28)');
  glow.addColorStop(1, 'rgba(255, 200, 140, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(sunCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }));
  sun.position.set(-150, 105, -230);
  sun.scale.set(120, 120, 1);
  sun.name = 'Low sun';
  scene.add(sun);
}

const clouds = [];
function createCloud(x, y, z) {
  const material = new THREE.MeshBasicMaterial({ color: 0xf8eddc, transparent: true, opacity: 0.9, fog: true });
  const group = new THREE.Group();
  const puffs = [
    [0, 0, 0, 11, 1.3, 5.5],
    [6, 0.8, 1, 6, 1.1, 4],
    [-5.5, 0.5, -1, 5.5, 1, 3.6],
    [1.5, 1.7, 0.5, 5, 0.9, 3],
  ];
  for (const [px, py, pz, w, h, d] of puffs) {
    const puff = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    puff.position.set(px, py, pz);
    group.add(puff);
  }
  group.position.set(x, y, z);
  group.userData.speed = 0.35 + Math.random() * 0.5;
  group.name = 'Cloud';
  scene.add(group);
  clouds.push(group);
}

createSkyDome();
createSunSprite();
createCloud(-55, 40, 25);
createCloud(18, 46, -60);
createCloud(62, 38, 18);
createCloud(-30, 35, 70);
createCloud(85, 43, -35);

// ---- world, player, interaction --------------------------------------------

const world = createIslandWorld(seed);
const terrainMesh = createTerrainMesh(world, scene);
let terrainDirty = false;

let score = 0;
let gemsCollected = 0;
let relicCollected = false;
let bestScore = 0;
let runActive = false;
let runEnded = false;
let lastResult = null;

let toastTimer = 0;
function showToast(text) {
  toastElement.textContent = text;
  toastElement.classList.add('visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastElement.classList.remove('visible'), 2400);
}

const shrines = createShrines({
  world,
  scene,
  sites: world.shrineSites,
  onShrineComplete: (shrine) => {
    showToast(`${shrine.name} shrine complete · its Skygem wakes`);
    gems.unlock(shrine.shrineIndex);
  },
});

const crumble = createCrumble({
  world,
  scene,
  bounds: world.islandBounds,
  onTerrainChanged: () => {
    terrainDirty = true;
  },
  onWarning: () => showToast('The outer ring is giving way…'),
  onRingDetached: () => showToast('A ring of the isle breaks away.'),
  onComplete: () => endRun('crumbled'),
});

const gems = createGems({
  scene,
  sites: world.shrineSites,
  hiddenSite: world.hiddenSite,
  onGemCollected: () => {
    gemsCollected += 1;
    score += 150;
    crumble.setGemCount(gemsCollected);
    showToast(`Skygem ${gemsCollected} of 5 · +150`);
    if (gemsCollected >= 5) endRun('won');
  },
  onRelicCollected: () => {
    relicCollected = true;
    score += 300;
    showToast('Sky Relic +300');
  },
});

const player = createPlayer({
  camera,
  world,
  canvas,
  spawn: world.spawn,
  onFall: () => endRun('void'),
});

const interaction = createBlockInteraction({
  world,
  scene,
  camera,
  player,
  shrine: shrines,
  onWorldChange: () => {
    terrainDirty = true;
  },
  onBlockBroken: (blockId) => {
    if (blockId === BLOCK.STARITE_ORE) {
      score += 25;
      showToast('Starite Ore +25');
    }
  },
  onLockedBlock: () => showToast('That stone is bound to the shrine.'),
});

// ---- HUD --------------------------------------------------------------------

const slotElements = [];
const slotCounts = [];
PLACEABLE_BLOCKS.forEach((blockId, index) => {
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.appendChild(createBlockIcon(blockId));
  const key = document.createElement('span');
  key.className = 'key';
  key.textContent = String(index + 1);
  const count = document.createElement('span');
  count.className = 'count';
  slot.append(key, count);
  hotbarElement.appendChild(slot);
  slotElements.push(slot);
  slotCounts.push(count);
});

function updateHud() {
  const state = interaction.getHudState();
  slotElements.forEach((slot, index) => {
    slot.classList.toggle('selected', index === state.selectedIndex);
    slotCounts[index].textContent = String(state.counts[PLACEABLE_BLOCKS[index]] ?? 0);
  });
  if (state.aimedName === null) aimLabel.textContent = '';
  else if (state.aimedBlockId === BLOCK.SKYGEM_CRYSTAL) aimLabel.textContent = 'Skygem Crystal · unyielding';
  else aimLabel.textContent = state.aimedName;
  if (state.progress > 0.001) {
    mineMeter.classList.add('active');
    mineFill.style.width = `${Math.round(state.progress * 100)}%`;
  } else {
    mineMeter.classList.remove('active');
    mineFill.style.width = '0%';
  }
}

// ---- start, pause and pointer lock -----------------------------------------

let hasStarted = false;

function showTitle() {
  titleScreen.hidden = false;
  hudElement.classList.add('hidden');
}

function showPlaying() {
  titleScreen.hidden = true;
  endScreen.hidden = true;
  hudElement.classList.remove('hidden');
}

/** Close the run, remember the best score of this visit, and show the result card. */
function endRun(result) {
  if (runEnded) return;
  runEnded = true;
  runActive = false;
  lastResult = result;
  if (result === 'won') crumble.stop();
  bestScore = Math.max(bestScore, score);
  const won = result === 'won';
  endEyebrow.textContent = won ? 'The isle holds' : 'The isle falls';
  endHeading.textContent = won ? 'Five Skygems home' : result === 'void' ? 'Into the clouds' : 'The last stone goes';
  endMessage.textContent = won
    ? 'The crumbling stops. Edgefall Isle drifts on, lighter by five bright stones.'
    : result === 'void'
      ? 'You stepped past the edge and the clouds closed over you.'
      : 'The final ring of the island broke away. Nothing is left to stand on.';
  endGems.textContent = `${gemsCollected} / 5`;
  endScore.textContent = String(score);
  endBest.textContent = String(bestScore);
  endScreen.hidden = false;
  hudElement.classList.add('hidden');
  titleScreen.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
}

/** Rebuild the same island, empty the inventories and start a fresh run in place. */
function resetRun() {
  runEnded = false;
  runActive = true;
  lastResult = null;
  score = 0;
  gemsCollected = 0;
  relicCollected = false;
  world.regenerate();
  rebuildTerrainMesh(terrainMesh, world);
  terrainDirty = false;
  player.respawn();
  interaction.resetInventory();
  crumble.reset();
  shrines.reset();
  gems.reset();
  endScreen.hidden = true;
  titleScreen.hidden = true;
  hudElement.classList.remove('hidden');
  hasStarted = true;
  updateHud();
  player.requestPointerLock();
}

titleScreen.addEventListener('click', () => {
  if (runEnded) return;
  runActive = true;
  player.requestPointerLock();
});

restartButton.addEventListener('click', (event) => {
  event.stopPropagation();
  resetRun();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyR' && runEnded) resetRun();
});

document.addEventListener('pointerlockchange', () => {
  if (player.isPointerLocked()) {
    if (runEnded) return;
    hasStarted = true;
    runActive = true;
    showPlaying();
    return;
  }
  if (runEnded) return;
  if (hasStarted) {
    titleHeading.textContent = 'Paused';
    titleMessage.textContent = 'The isle waits. Click to take the mouse back.';
    playButton.textContent = 'Return to the isle';
  }
  showTitle();
});

document.addEventListener('pointerlockerror', () => {
  titleMessage.textContent = 'The browser would not capture the mouse. Click again to try once more.';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- the loop ---------------------------------------------------------------

player.update(0);
const clock = new THREE.Clock();
let accumulator = 0;

/** One fixed simulation step for every system in the run. */
function simulate(dt) {
  player.update(dt);
  if (runEnded) return;
  interaction.update(dt);
  if (runEnded) return;
  crumble.update(dt);
  if (runEnded) return;
  shrines.update(dt);
  gems.update(dt, player.getPosition());
}

function flushTerrain() {
  if (!terrainDirty) return;
  rebuildTerrainMesh(terrainMesh, world);
  terrainDirty = false;
}

function frame() {
  window.requestAnimationFrame(frame);
  const delta = Math.min(clock.getDelta(), 0.1);

  if (runActive && !runEnded && player.isPointerLocked()) {
    accumulator += delta;
    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
      simulate(STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === MAX_STEPS_PER_FRAME) accumulator = 0;
  } else {
    accumulator = 0;
  }

  flushTerrain();

  for (const cloud of clouds) {
    cloud.position.x += cloud.userData.speed * delta;
    if (cloud.position.x > 110) cloud.position.x = -110;
  }

  updateHud();
  renderer.render(scene, camera);
}

/** Run the simulation forward without a pointer lock, so a headless browser can test a run. */
function advance(seconds) {
  let remaining = Math.max(0, seconds);
  let steps = 0;
  while (remaining > 0 && !runEnded && steps < 5000) {
    simulate(STEP);
    remaining -= STEP;
    steps += 1;
  }
  flushTerrain();
  updateHud();
  return steps;
}

// A small window onto the run for automated checks: state in, no cheats in normal play.
window.__edgefall = {
  state: () => {
    const hud = interaction.getHudState();
    const position = player.getPosition();
    return {
      mode: runEnded ? 'ended' : player.isPointerLocked() ? 'playing' : 'paused',
      started: hasStarted,
      result: lastResult,
      score,
      best: Math.max(bestScore, score),
      gems: gemsCollected,
      relic: relicCollected,
      crumble: crumble.getState(),
      shrine: shrines.nearestState(position),
      shrines: shrines.getState(),
      gemState: gems.getState(),
      player: { x: position.x, y: position.y, z: position.z },
      endScreenVisible: !endScreen.hidden,
      counts: { ...hud.counts },
      selected: hud.selectedBlockId,
      aimedName: hud.aimedName,
      aimedBlockId: hud.aimedBlockId,
      miningProgress: hud.progress,
    };
  },
  teleport: (x, y, z, yaw, pitch) => player.teleport(x, y, z, yaw, pitch),
  setSelected: (index) => interaction.setSelectedIndex(index),
  placeBlockAt: (x, y, z) => interaction.placeBlockAt(x, y, z),
  mineBlockAt: (x, y, z) => interaction.breakBlock(x, y, z),
  blockAt: (x, y, z) => world.getBlock(x, y, z),
  advance,
  restart: resetRun,
};

window.requestAnimationFrame(frame);
