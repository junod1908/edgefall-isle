// The five Skygem crystals and the optional Sky Relic. A gem sleeps above its shrine's pedestal
// until that shrine's pattern is complete; then it sinks down to the pedestal, chiming, and can be
// carried away by touch. The relic waits on the hidden islet below the isle.
import * as THREE from '../vendor/three.module.min.js';

const HOVER_HEIGHT = 1.6;
const REST_HEIGHT = 0.42;
const DESCEND_SECONDS = 1.2;
const TOUCH_DISTANCE = 1.15;
// A gem resting on a two-block pedestal sits 2.4 blocks above the pad under the player's feet,
// so reaching up to it has to count as a touch.
const TOUCH_ABOVE = 3.05;
const TOUCH_BELOW = 0.9;

function glowTexture(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 64);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.35, outer);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let audio = null;
/** A short synthesized chime; no sound file is loaded. Browsers start audio after the first click. */
function playChime(frequencies) {
  try {
    audio = audio ?? new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const start = audio.currentTime;
    frequencies.forEach((frequency, index) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + index * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.14, start + index * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + index * 0.09 + 0.9);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start + index * 0.09);
      oscillator.stop(start + index * 0.09 + 0.95);
    });
  } catch {
    // Audio is a flourish, never a requirement.
  }
}

/**
 * Create the five Skygems and the Sky Relic. `onGemCollected` and `onRelicCollected` are called
 * once each when the player touches them. `unlock(index)` frees a shrine's gem after its pattern.
 */
export function createGems({ scene, sites, hiddenSite, onGemCollected, onRelicCollected }) {
  const skyGlow = glowTexture('rgba(236, 228, 255, 1)', 'rgba(150, 128, 255, 0.5)');
  const relicGlow = glowTexture('rgba(255, 248, 210, 1)', 'rgba(255, 200, 90, 0.5)');
  const gems = sites.map((site) => {
    const pedestalX = site.minX + 0.5;
    const pedestalZ = site.minZ + 0.5;
    const hoverY = site.surfaceY + 3 + HOVER_HEIGHT;
    const restY = site.surfaceY + 3 + REST_HEIGHT;
    const group = new THREE.Group();
    group.name = 'Skygem Crystal';
    const material = new THREE.MeshBasicMaterial({ color: 0x8a7dd0, transparent: true, opacity: 0.6 });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), material);
    crystal.scale.y = 1.35;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: skyGlow,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    glow.scale.set(2.1, 2.1, 1);
    group.add(crystal, glow);
    group.position.set(pedestalX, hoverY, pedestalZ);
    scene.add(group);
    return {
      index: site.shrineIndex,
      group,
      crystal,
      glow,
      material,
      pedestalX,
      pedestalZ,
      hoverY,
      restY,
      state: 'locked',
      descend: 0,
      collected: false,
    };
  });

  const relic = {
    x: hiddenSite.minX + 1.5,
    y: hiddenSite.surfaceY + 2.65,
    z: hiddenSite.minZ + 1.5,
    collected: false,
    group: new THREE.Group(),
    spin: 0,
  };
  const relicMaterial = new THREE.MeshBasicMaterial({ color: 0xf2c14e });
  const gold = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), relicMaterial);
  gold.scale.y = 1.25;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 18), new THREE.MeshBasicMaterial({ color: 0xffe6a3 }));
  band.rotation.x = Math.PI / 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: relicGlow,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(1.7, 1.7, 1);
  relic.group.add(gold, band, glow);
  relic.group.position.set(relic.x, relic.y, relic.z);
  relic.group.name = 'Sky Relic';
  scene.add(relic.group);

  let time = 0;

  function unlock(index) {
    const gem = gems.find((candidate) => candidate.index === index);
    if (gem === undefined || gem.state !== 'locked') return;
    gem.state = 'descending';
    gem.descend = 0;
    gem.material.opacity = 1;
    gem.material.color.setHex(0xc9bcff);
    gem.glow.material.opacity = 0.85;
    playChime([784, 1046.5]);
  }

  function touches(playerPosition, x, y, z) {
    const horizontal = Math.hypot(playerPosition.x - x, playerPosition.z - z);
    if (horizontal > TOUCH_DISTANCE) return false;
    return y > playerPosition.y - TOUCH_BELOW && y < playerPosition.y + TOUCH_ABOVE;
  }

  function update(dt, playerPosition) {
    time += dt;
    for (const gem of gems) {
      if (gem.collected) continue;
      let y = gem.hoverY;
      if (gem.state === 'descending') {
        gem.descend = Math.min(1, gem.descend + dt / DESCEND_SECONDS);
        const ease = 1 - (1 - gem.descend) ** 3;
        y = gem.hoverY + (gem.restY - gem.hoverY) * ease;
        if (gem.descend >= 1) gem.state = 'ready';
      } else if (gem.state === 'ready') {
        y = gem.restY + Math.sin(time * 2.2 + gem.index) * 0.04;
      } else {
        y = gem.hoverY + Math.sin(time * 1.5 + gem.index * 1.3) * 0.12;
      }
      gem.group.position.y = y;
      gem.group.rotation.y += dt * (gem.state === 'locked' ? 0.35 : 0.95);
      const pulse = 0.92 + Math.sin(time * 2.4 + gem.index) * 0.07;
      gem.crystal.scale.set(pulse, pulse * 1.35, pulse);
      if (gem.state === 'locked') {
        gem.material.color.setHex(0x8a7dd0);
        gem.material.opacity = 0.6;
        gem.glow.material.opacity = 0.3 + Math.sin(time * 1.5) * 0.06;
      } else {
        gem.glow.material.opacity = 0.75 + Math.sin(time * 3 + gem.index) * 0.12;
      }
      if (gem.state === 'ready' && touches(playerPosition, gem.pedestalX, y, gem.pedestalZ)) {
        gem.collected = true;
        gem.state = 'collected';
        gem.group.visible = false;
        playChime([1046.5, 1318.5, 1568]);
        if (onGemCollected) onGemCollected(gem.index);
      }
    }

    if (!relic.collected) {
      relic.spin += dt;
      relic.group.position.y = relic.y + Math.sin(time * 1.8) * 0.09;
      relic.group.rotation.y = relic.spin * 0.8;
      if (touches(playerPosition, relic.x, relic.group.position.y, relic.z)) {
        relic.collected = true;
        relic.group.visible = false;
        playChime([523.25, 783.99, 1046.5]);
        if (onRelicCollected) onRelicCollected();
      }
    }
  }

  function reset() {
    for (const gem of gems) {
      gem.state = 'locked';
      gem.descend = 0;
      gem.collected = false;
      gem.group.visible = true;
      gem.group.position.y = gem.hoverY;
      gem.material.color.setHex(0x8a7dd0);
      gem.material.opacity = 0.6;
      gem.glow.material.opacity = 0.3;
    }
    relic.collected = false;
    relic.group.visible = true;
    relic.group.position.y = relic.y;
    relic.spin = 0;
  }

  return {
    update,
    reset,
    unlock,
    getState: () => ({
      collected: gems.filter((gem) => gem.collected).length,
      total: gems.length,
      relicCollected: relic.collected,
      gems: gems.map((gem) => ({
        index: gem.index,
        state: gem.state,
        x: gem.pedestalX,
        y: gem.group.position.y,
        z: gem.pedestalZ,
      })),
    }),
  };
}
