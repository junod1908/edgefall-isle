// Boots Edgefall Isle: builds the sky, the floating world and the HUD, starts play on a click,
// and runs one fixed-step simulation with a render every frame.
import * as THREE from '../vendor/three.module.min.js';
import { createAudio, toggleMute } from './audio.js';
import { BLOCK } from './blocks.js';
import { createCrumble } from './crumble.js';
import { createGems } from './gems.js';
import { createHud } from './hud.js';
import { createTerrainMesh, rebuildTerrainMesh } from './mesher.js';
import { createBlockInteraction } from './mining.js';
import { createBlockParticles } from './particles.js';
import { createPlayer } from './player.js';
import { createShrines } from './shrines.js';
import { createIslandWorld } from './worldgen.js';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;
const DUSK_SECONDS = 78;

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 1000000);

const canvas = document.getElementById('game');
const titleScreen = document.getElementById('title-screen');
const titleEyebrow = titleScreen.querySelector('.eyebrow');
const titleHeading = document.getElementById('title-heading');
const titleMessage = document.getElementById('title-message');
const playButton = document.getElementById('play-button');
const endScreen = document.getElementById('end-screen');
const endEyebrow = document.getElementById('end-eyebrow');
const endHeading = document.getElementById('end-heading');
const endMessage = document.getElementById('end-message');
const endGems = document.getElementById('end-gems');
const endScore = document.getElementById('end-score');
const endBest = document.getElementById('end-best');
const restartButton = document.getElementById('restart-button');

const audio = createAudio();
const hud = createHud();

// ---- renderer, camera, sky --------------------------------------------------

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf0c9a4, 60, 275);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 700);
camera.rotation.order = 'YXZ';

const SKY_COOL = { top: new THREE.Color(0x2f6f86), horizon: new THREE.Color(0xf4c9a2) };
const SKY_DUSK = { top: new THREE.Color(0x3a3468), horizon: new THREE.Color(0xf08a55) };
const skyTop = new THREE.Color();
const skyHorizon = new THREE.Color();

function createSkyDome() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: SKY_COOL.top.clone() },
      horizonColor: { value: SKY_COOL.horizon.clone() },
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
  return material;
}

const skyMaterial = createSkyDome();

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
  return sun;
}

const sun = createSunSprite();

const clouds = [];
function createCloud(x, y, z, scale = 1) {
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, fog: true });
  const group = new THREE.Group();
  const puffs = [
    [0, 0, 0, 11, 1.1, 5.5],
    [6, 0.7, 1, 6, 0.9, 4],
    [-5.5, 0.4, -1, 5.5, 0.8, 3.6],
    [1.5, 1.5, 0.5, 5, 0.7, 3],
  ];
  for (const [px, py, pz, w, h, d] of puffs) {
    const puff = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    puff.position.set(px, py, pz);
    group.add(puff);
  }
  group.position.set(x, y, z);
  group.scale.setScalar(scale);
  group.userData.speed = 0.3 + Math.random() * 0.45;
  group.name = 'Cloud';
  scene.add(group);
  clouds.push(group);
}

// Far below the isle, so they read as weather under a floating island.
createCloud(-58, 4, 26);
createCloud(22, 1, -62);
createCloud(66, 7, 20, 1.15);
createCloud(-34, 2, 72);
createCloud(88, 9, -38, 1.25);
createCloud(-8, -1, 12, 0.9);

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
let runTime = 0;

const particles = createBlockParticles({ scene });

const shrines = createShrines({
  world,
  scene,
  sites: world.shrineSites,
  onShrineComplete: (shrine) => {
    hud.showToast(`${shrine.name} shrine complete · its Skygem wakes`);
    gems.unlock(shrine.shrineIndex);
  },
  onPositionLocked: () => audio.sparkle(),
});

const crumble = createCrumble({
  world,
  scene,
  bounds: world.islandBounds,
  onTerrainChanged: () => {
    terrainDirty = true;
  },
  onWarning: () => {
    hud.showToast('The outer ring is giving way…');
    audio.startRumble();
  },
  onRingDetached: () => {
    hud.showToast('A ring of the isle breaks away.');
    audio.stopRumble();
  },
  onComplete: () => {
    audio.stopRumble();
    endRun('crumbled');
  },
});

const gems = createGems({
  scene,
  sites: world.shrineSites,
  hiddenSite: world.hiddenSite,
  onGemUnlocked: () => audio.chime(),
  onGemCollected: () => {
    gemsCollected += 1;
    score += 150;
    crumble.setGemCount(gemsCollected);
    hud.showToast(`Skygem ${gemsCollected} of 5 · +150`);
    audio.chime();
    if (gemsCollected >= 5) endRun('won');
  },
  onRelicCollected: () => {
    relicCollected = true;
    score += 300;
    hud.showToast('Sky Relic +300');
    audio.chime();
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
  onBlockBroken: (blockId, x, y, z) => {
    particles.burst(blockId, x, y, z);
    audio.knock();
    if (blockId === BLOCK.STARITE_ORE) {
      score += 25;
      hud.showToast('Starite Ore +25');
    }
  },
  onBlockPlaced: () => audio.thock(),
  onLockedBlock: () => hud.showToast('That stone is bound to the shrine.'),
});

// ---- sky warmth -------------------------------------------------------------

/** Ease the sky and fog from clear morning blue toward a dusk orange as a run goes on. */
function updateSky() {
  const t = Math.min(1, runTime / DUSK_SECONDS);
  const ease = t * t * (3 - 2 * t);
  skyTop.copy(SKY_COOL.top).lerp(SKY_DUSK.top, ease);
  skyHorizon.copy(SKY_COOL.horizon).lerp(SKY_DUSK.horizon, ease);
  skyMaterial.uniforms.topColor.value.copy(skyTop);
  skyMaterial.uniforms.horizonColor.value.copy(skyHorizon);
  scene.fog.color.copy(skyHorizon);
  sun.material.color.setRGB(1, 1 - ease * 0.12, 1 - ease * 0.28);
}

// ---- start, pause and pointer lock -----------------------------------------

let hasStarted = false;

function showTitle() {
  titleScreen.hidden = false;
  hud.setVisible(false);
}

function showPlaying() {
  titleScreen.hidden = true;
  endScreen.hidden = true;
  hud.setVisible(true);
}

/** Close the run, remember the best score of this visit, and show the result card. */
function endRun(result) {
  if (runEnded) return;
  runEnded = true;
  runActive = false;
  lastResult = result;
  audio.stopRumble();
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
  hud.setVisible(false);
  titleScreen.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  if (won) audio.win();
  else audio.lose();
}

/** Rebuild the same island, empty the inventories and start a fresh run in place. */
function resetRun() {
  runEnded = false;
  runActive = true;
  lastResult = null;
  runTime = 0;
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
  particles.reset();
  audio.stopRumble();
  updateSky();
  endScreen.hidden = true;
  titleScreen.hidden = true;
  hud.setVisible(true);
  hasStarted = true;
  hud.update({ interaction, score, gems: gemsCollected, crumble: crumble.getState(), shrine: shrines.nearestState(player.getPosition()) });
  player.requestPointerLock();
}

titleScreen.addEventListener('click', () => {
  if (runEnded) return;
  audio.unlock();
  runActive = true;
  player.requestPointerLock();
});

restartButton.addEventListener('click', (event) => {
  event.stopPropagation();
  audio.unlock();
  resetRun();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyR' && runEnded) resetRun();
  if (event.code === 'KeyM') hud.setMuted(toggleMute());
});

document.addEventListener('pointerlockchange', () => {
  if (player.isPointerLocked()) {
    if (runEnded) return;
    hasStarted = true;
    runActive = true;
    showPlaying();
    if (crumble.getState().warning) audio.startRumble();
    return;
  }
  audio.stopRumble();
  if (runEnded) return;
  if (hasStarted) {
    titleEyebrow.textContent = 'The isle waits';
    titleHeading.textContent = 'Paused';
    titleMessage.textContent = 'Click to take the mouse back. The isle is not crumbling while you are away.';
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
updateSky();
const clock = new THREE.Clock();
let accumulator = 0;

/** One fixed simulation step for every system in the run. */
function simulate(dt) {
  player.update(dt);
  if (runEnded) return;
  runTime += dt;
  interaction.update(dt);
  if (runEnded) return;
  crumble.update(dt);
  if (runEnded) return;
  shrines.update(dt);
  gems.update(dt, player.getPosition());
  particles.update(dt);
}

function flushTerrain() {
  if (!terrainDirty) return;
  rebuildTerrainMesh(terrainMesh, world);
  terrainDirty = false;
}

function paintHud() {
  hud.update({
    interaction,
    score,
    gems: gemsCollected,
    crumble: crumble.getState(),
    shrine: shrines.nearestState(player.getPosition()),
  });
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
    if (cloud.position.x > 115) cloud.position.x = -115;
  }
  updateSky();

  paintHud();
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
  paintHud();
  return steps;
}

// A small window onto the run for automated checks: state in, no cheats in normal play.
window.__edgefall = {
  state: () => {
    const hudState = interaction.getHudState();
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
      counts: { ...hudState.counts },
      selected: hudState.selectedBlockId,
      aimedName: hudState.aimedName,
      aimedBlockId: hudState.aimedBlockId,
      miningProgress: hudState.progress,
      visuals: {
        skyTop: `#${skyTop.getHexString()}`,
        skyHorizon: `#${skyHorizon.getHexString()}`,
        particles: particles.getCount(),
      },
      hud: {
        gemCount: document.getElementById('hud-gem-count').textContent,
        crumbleWidth: document.getElementById('hud-crumble-fill').style.width,
        warning: document.getElementById('hud-crumble').classList.contains('warning'),
        score: document.getElementById('hud-score').textContent,
        integrityWidth: document.getElementById('hud-integrity-fill').style.width,
        context: document.getElementById('hud-context').textContent,
        selectedSlot: [...document.querySelectorAll('#hotbar .slot')].findIndex((slot) => slot.classList.contains('selected')),
      },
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

// ---- staged screenshots (?shot=start|play|end) -------------------------------

/** Yaw and pitch that put a point at the centre of the screen, seen from a standing spot. */
function lookAngles(fromX, fromZ, target) {
  const dx = target.x - fromX;
  const dy = target.y - (player.getPosition().y + 1.62);
  const dz = target.z - fromZ;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/** The centre of a shrine's ghost pattern, in world units. */
function patternCentre(index) {
  const pattern = shrines.getState()[index].positions;
  const centre = { x: 0, y: 0, z: 0 };
  for (const position of pattern) {
    centre.x += position.x + 0.5;
    centre.y += position.y + 0.8;
    centre.z += position.z + 0.5;
  }
  centre.x /= pattern.length;
  centre.y /= pattern.length;
  centre.z /= pattern.length;
  return centre;
}

/**
 * A run in progress: bridge the gap out to the west shrine with carried blocks, then stand on
 * the bridge facing its ghost pattern. Every block placed here is a real placement.
 */
function stageBridgeRun() {
  const site = world.shrineSites[4]; // the west islet, level with the main island
  const bridgeZ = site.minZ + 2;
  const placeCarried = (x, y, z) => {
    for (const slot of [2, 1, 0]) { // stone, then dirt, then grass: whatever is in the pack
      interaction.setSelectedIndex(slot);
      if (interaction.placeBlockAt(x, y, z)) return true;
    }
    return false;
  };
  for (let x = site.minX + site.size; x < 35; x += 1) placeCarried(x, site.surfaceY, bridgeZ);
  // A short jetty south of the islet, so the ghost pattern is seen along its whole row.
  for (let z = bridgeZ + 3; z <= bridgeZ + 5; z += 1) placeCarried(site.minX + 2, site.surfaceY, z);
  const fromX = site.minX + 2.5;
  const fromZ = bridgeZ + 5.5;
  player.teleport(fromX, site.surfaceY + 1, fromZ, 0, 0);
  const centre = patternCentre(4);
  const { yaw, pitch } = lookAngles(fromX, fromZ, centre);
  player.teleport(fromX, site.surfaceY + 1, fromZ, yaw, pitch);
}

const shotMode = params.get('shot');

if (shotMode === 'start') {
  // The title card over the spawn view, turned toward the trees and the open sky.
  player.teleport(world.spawn.x, world.spawn.y, world.spawn.z, 0.8, -0.1);
} else if (shotMode === 'play') {
  runActive = true;
  hasStarted = true;
  showPlaying();
  stageBridgeRun();
  advance(4);
} else if (shotMode === 'end') {
  // A real run: finish one shrine, carry its Skygem, then step off the edge into the void.
  runActive = true;
  hasStarted = true;
  showPlaying();
  const slotForKind = new Map([[BLOCK.GRASS, 0], [BLOCK.DIRT, 1], [BLOCK.STONE, 2], [BLOCK.TIMBER, 3], [BLOCK.STARITE_ORE, 4]]);
  for (const position of shrines.getState()[2].positions) {
    interaction.setSelectedIndex(slotForKind.get(position.kind));
    interaction.placeBlockAt(position.x, position.y, position.z);
  }
  advance(2);
  const site = world.shrineSites[2];
  player.teleport(site.minX + 1.5, site.surfaceY + 1, site.minZ + 0.5, 0, 0);
  advance(0.5);
  player.teleport(80, 30, 80, Math.PI, -1.1);
  advance(5);
}

window.requestAnimationFrame(frame);
