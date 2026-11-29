// The in-play HUD: Skygems, the next-crumble clock, score, the island's integrity, the shrine
// context line and the carried-block inventory. It only reads state and paints the page.
import { BLOCK, PLACEABLE_BLOCKS, createBlockIcon } from './blocks.js';

const NEAR_SHRINE = 16;
const GEM_TOTAL = 5;

/** Cache every element the HUD touches once, build the hotbar, and return an update function. */
export function createHud() {
  const root = document.getElementById('hud');
  const gemCount = document.getElementById('hud-gem-count');
  const gemPips = document.getElementById('hud-gem-pips');
  const crumblePanel = document.getElementById('hud-crumble');
  const crumbleFill = document.getElementById('hud-crumble-fill');
  const crumbleTime = document.getElementById('hud-crumble-time');
  const crumbleLabel = crumblePanel.querySelector('.hud-label');
  const scoreValue = document.getElementById('hud-score');
  const integrityFill = document.getElementById('hud-integrity-fill');
  const integrityValue = document.getElementById('hud-integrity-value');
  const contextLine = document.getElementById('hud-context');
  const hotbar = document.getElementById('hotbar');
  const aimLabel = document.getElementById('aim-label');
  const mineMeter = document.getElementById('mine-meter');
  const mineFill = document.getElementById('mine-fill');
  const toast = document.getElementById('toast');
  // The controls line sits on the title card; `setMuted` only swaps its trailing label.
  const muteControl = document.getElementById('mute-control');
  const muteText = muteControl === null ? null : muteControl.lastChild;

  const pips = [];
  for (let i = 0; i < GEM_TOTAL; i += 1) {
    const pip = document.createElement('b');
    gemPips.appendChild(pip);
    pips.push(pip);
  }

  const slots = PLACEABLE_BLOCKS.map((blockId, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.appendChild(createBlockIcon(blockId));
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(index + 1);
    const count = document.createElement('span');
    count.className = 'count';
    slot.append(key, count);
    hotbar.appendChild(slot);
    return { slot, count, blockId };
  });

  let toastTimer = 0;
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2400);
  }

  function updateCrumble(state) {
    const warning = state.phase === 'warning';
    const stopped = state.stopped;
    crumblePanel.classList.toggle('warning', warning);
    if (stopped) {
      crumbleFill.style.width = '0%';
      crumbleTime.textContent = 'safe';
      crumbleLabel.textContent = 'The isle holds';
    } else if (warning) {
      crumbleFill.style.width = '100%';
      crumbleTime.textContent = `${Math.max(1, Math.ceil(state.warningSecondsLeft))}s`;
      crumbleLabel.textContent = 'Ring falling';
    } else {
      const share = state.interval > 0 ? state.secondsLeft / state.interval : 0;
      crumbleFill.style.width = `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`;
      crumbleTime.textContent = `${Math.max(0, Math.ceil(state.secondsLeft))}s`;
      crumbleLabel.textContent = 'Next crumble';
    }
  }

  /**
   * Paint one frame of HUD state. Everything is passed in, so the HUD stays a pure view:
   * `{ interaction, score, gems, crumble, shrine }`.
   */
  function update({ interaction, score, gems, crumble, shrine }) {
    const state = interaction.getHudState();
    gemCount.innerHTML = `${gems} <i>/ ${GEM_TOTAL}</i>`;
    pips.forEach((pip, index) => pip.classList.toggle('on', index < gems));
    scoreValue.textContent = String(score);
    updateCrumble(crumble);

    const integrity = Math.round(crumble.integrity);
    integrityFill.style.width = `${Math.max(0, Math.min(100, integrity))}%`;
    integrityFill.classList.toggle('mid', integrity < 66 && integrity >= 33);
    integrityFill.classList.toggle('low', integrity < 33);
    integrityValue.textContent = `${integrity}%`;

    const near = shrine !== null && !shrine.complete && shrine.distance <= NEAR_SHRINE;
    contextLine.textContent = near ? `Shrine: ${shrine.matched} of ${shrine.total} blocks matched` : '';
    contextLine.classList.toggle('visible', near);

    for (const { slot, count, blockId } of slots) {
      slot.classList.toggle('selected', blockId === state.selectedBlockId);
      count.textContent = String(state.counts[blockId] ?? 0);
    }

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

  return {
    update,
    showToast,
    setVisible: (visible) => root.classList.toggle('hidden', !visible),
    setMuted: (muted) => {
      if (muteText !== null) muteText.textContent = muted ? ' unmute' : ' mute';
    },
  };
}
