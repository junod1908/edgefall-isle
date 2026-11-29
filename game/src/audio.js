// Every sound in Edgefall Isle is synthesised here with WebAudio: no audio file is loaded.
// Calls are safe before the first click; a browser simply stays silent until audio is unlocked.

const MASTER_GAIN = 0.6;

let context = null;
let master = null;
let noiseBuffer = null;
let rumble = null;
let muted = false;

function ensure() {
  if (context === null) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function noise() {
  if (noiseBuffer === null) {
    noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.5), context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** A short tone with an exponential fade; the basic unit of every sound below. */
function tone({ frequency, endFrequency = frequency, type = 'sine', duration = 0.2, gain = 0.15, delay = 0, attack = 0.005 }) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

/** A filtered burst of noise, for knocks, thuds and the rumble's body. */
function burst({ duration = 0.09, gain = 0.12, frequency = 700, q = 0.8, delay = 0 }) {
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = noise();
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(gain, start);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(envelope).connect(master);
  source.start(start);
  source.stop(start + duration + 0.02);
}

function safe(play) {
  try {
    if (ensure() === null) return;
    play(context);
  } catch {
    // Sound is a flourish, never a requirement.
  }
}

/** Mute or unmute every sound in the game; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (master !== null) master.gain.value = muted ? 0 : MASTER_GAIN;
  return muted;
}

export function createAudio() {
  function knock() {
    if (muted) return;
    safe(() => {
      burst({ duration: 0.085, gain: 0.16, frequency: 540, q: 1.1 });
      tone({ frequency: 150, endFrequency: 72, type: 'square', duration: 0.09, gain: 0.08 });
    });
  }

  function thock() {
    if (muted) return;
    safe(() => {
      burst({ duration: 0.05, gain: 0.07, frequency: 320, q: 1.4 });
      tone({ frequency: 190, endFrequency: 120, type: 'sine', duration: 0.11, gain: 0.12 });
    });
  }

  function sparkle() {
    if (muted) return;
    safe(() => {
      tone({ frequency: 1568, type: 'sine', duration: 0.22, gain: 0.1 });
      tone({ frequency: 2093, type: 'sine', duration: 0.3, gain: 0.07, delay: 0.05 });
      tone({ frequency: 3136, type: 'triangle', duration: 0.16, gain: 0.035, delay: 0.1 });
    });
  }

  function chime() {
    if (muted) return;
    safe(() => {
      [1046.5, 1318.5, 1568].forEach((frequency, index) => {
        tone({ frequency, type: 'sine', duration: 0.55, gain: 0.11, delay: index * 0.07, attack: 0.012 });
        tone({ frequency: frequency * 2, type: 'triangle', duration: 0.3, gain: 0.02, delay: index * 0.07 + 0.01 });
      });
    });
  }

  function startRumble() {
    if (muted) return;
    safe(() => {
      if (rumble !== null) return;
      const source = context.createBufferSource();
      source.buffer = noise();
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 170;
      filter.Q.value = 0.9;
      const tremolo = context.createOscillator();
      const tremoloDepth = context.createGain();
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, context.currentTime);
      envelope.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.45);
      tremolo.frequency.value = 7.5;
      tremoloDepth.gain.value = 0.06;
      tremolo.connect(tremoloDepth).connect(envelope.gain);
      source.connect(filter).connect(envelope).connect(master);
      source.start();
      tremolo.start();
      rumble = { source, tremolo, envelope };
    });
  }

  function stopRumble() {
    safe(() => {
      if (rumble === null) return;
      const { source, tremolo, envelope } = rumble;
      rumble = null;
      const now = context.currentTime;
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.setValueAtTime(Math.max(0.0001, envelope.gain.value), now);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      source.stop(now + 0.4);
      tremolo.stop(now + 0.4);
    });
  }

  function win() {
    if (muted) return;
    safe(() => {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) => {
        tone({ frequency, type: 'triangle', duration: 0.5, gain: 0.1, delay: index * 0.13, attack: 0.01 });
        tone({ frequency: frequency * 2, type: 'sine', duration: 0.4, gain: 0.03, delay: index * 0.13 + 0.02 });
      });
      tone({ frequency: 2093, type: 'sine', duration: 0.9, gain: 0.05, delay: 0.62 });
    });
  }

  function lose() {
    if (muted) return;
    safe(() => {
      [392, 329.63, 261.63, 196].forEach((frequency, index) => {
        tone({ frequency, endFrequency: frequency * 0.97, type: 'triangle', duration: 0.6, gain: 0.1, delay: index * 0.17, attack: 0.02 });
      });
      burst({ duration: 0.5, gain: 0.05, frequency: 220, q: 0.5, delay: 0.1 });
    });
  }

  return {
    unlock: () => safe(() => {}),
    knock,
    thock,
    sparkle,
    chime,
    startRumble,
    stopRumble,
    win,
    lose,
  };
}
