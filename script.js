/* script.js - Commit 3: presets + persistence + minor UX */
let audioCtx = null;
let masterGain, aGainNode, bGainNode, aFilter, bFilter, lfoOsc;
let running = false;
let animationHandle = null;

const PRESETS_KEY = 'vibe_mixer_presets_v1';

function format(v, type) {
  if (type === 'gain') return parseFloat(v).toFixed(2);
  if (type === 'hz') return `${Math.round(v)} Hz`;
  return v;
}

function updateLabels() {
  document.getElementById('aGainLabel').textContent = format(document.getElementById('aGain').value, 'gain');
  document.getElementById('bGainLabel').textContent = format(document.getElementById('bGain').value, 'gain');
  document.getElementById('toneLabel').textContent = format(document.getElementById('tone').value, 'hz');
  document.getElementById('motionLabel').textContent = format(document.getElementById('motion').value);
}

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.7;
  masterGain.connect(audioCtx.destination);

  const oscA1 = audioCtx.createOscillator();
  const oscA2 = audioCtx.createOscillator();
  oscA1.type = 'saw';
  oscA2.type = 'saw';
  oscA1.frequency.value = 110;
  oscA2.frequency.value = 110 * 1.005;

  aFilter = audioCtx.createBiquadFilter();
  aFilter.type = 'lowpass';
  aFilter.frequency.value = parseFloat(document.getElementById('tone').value);

  aGainNode = audioCtx.createGain();
  aGainNode.gain.value = parseFloat(document.getElementById('aGain').value);

  oscA1.connect(aFilter);
  oscA2.connect(aFilter);
  aFilter.connect(aGainNode);
  aGainNode.connect(masterGain);

  oscA1.start();
  oscA2.start();

  const oscB = audioCtx.createOscillator();
  oscB.type = 'triangle';
  oscB.frequency.value = 220;

  bFilter = audioCtx.createBiquadFilter();
  bFilter.type = 'lowpass';
  bFilter.frequency.value = parseFloat(document.getElementById('tone').value) * 2;

  bGainNode = audioCtx.createGain();
  bGainNode.gain.value = parseFloat(document.getElementById('bGain').value);

  oscB.connect(bFilter);
  bFilter.connect(bGainNode);
  bGainNode.connect(masterGain);
  oscB.start();

  lfoOsc = { phase: 0 };

  audioCtx._nodes = { oscA1, oscA2, oscB, aFilter, bFilter, aGainNode, bGainNode };
}

function startEngine() {
  if (!audioCtx) initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  running = true;
  document.getElementById('start').textContent = 'Stop';
  loopVisuals();
  animateAudio();
}

function stopEngine() {
  running = false;
  document.getElementById('start').textContent = 'Start';
  cancelAnimationFrame(animationHandle);
}

function animateAudio() {
  const motion = parseFloat(document.getElementById('motion').value);
  const baseTone = parseFloat(document.getElementById('tone').value);
  lfoOsc.phase += 0.01 + motion * 0.06;
  if (lfoOsc.phase > Math.PI * 2) lfoOsc.phase -= Math.PI * 2;
  const lfo = (Math.sin(lfoOsc.phase) + 1) / 2;

  const aCut = baseTone + lfo * 800 * motion;
  const bCut = baseTone * 2 + (1 - lfo) * 1000 * motion;
  if (aFilter) aFilter.frequency.setTargetAtTime(aCut, audioCtx.currentTime, 0.02);
  if (bFilter) bFilter.frequency.setTargetAtTime(bCut, audioCtx.currentTime, 0.02);

  if (running) setTimeout(animateAudio, 30);
}

function loopVisuals() {
  const gradient = document.querySelector('.gradient');
  const motion = parseFloat(document.getElementById('motion').value);
  let t = 0;
  function frame() {
    t += 0.01 + motion * 0.045;
    const x = 50 + Math.sin(t) * 10;
    const y = 50 + Math.cos(t * 0.7) * 8;
    gradient.style.background = `radial-gradient(circle at ${x}% ${y}%, rgba(124,92,255,0.22), rgba(46,204,113,0.10), rgba(255,175,189,0.06))`;
    animationHandle = requestAnimationFrame(frame);
  }
  animationHandle = requestAnimationFrame(frame);
}

/* Presets management */
function loadPresets() {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn('Failed to load presets', e);
    return [];
  }
}

function savePresets(list) {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
}

function renderPresets() {
  const listEl = document.getElementById('presetList');
  const presets = loadPresets();
  if (!presets.length) { listEl.innerHTML = '<div class="small">No presets yet</div>'; return; }
  listEl.innerHTML = '';
  presets.forEach((p, i) => {
    const item = document.createElement('div');
    item.className = 'preset-item';
    item.innerHTML = `<div>
        <div style="font-weight:600">${p.name}</div>
        <div class="small">A:${p.a} B:${p.b} T:${p.tone} M:${p.motion}</div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="apply" data-i="${i}">Apply</button>
        <button class="del" data-i="${i}" style="background:#ff6b6b">Del</button>
      </div>`;
    listEl.appendChild(item);
  });
  // wire buttons
  listEl.querySelectorAll('.apply').forEach(b => b.addEventListener('click', () => {
    const i = parseInt(b.dataset.i, 10);
    applyPreset(i);
  }));
  listEl.querySelectorAll('.del').forEach(b => b.addEventListener('click', () => {
    const i = parseInt(b.dataset.i, 10);
    deletePreset(i);
  }));
}

function saveCurrentPreset() {
  const name = prompt('Preset name (short):', `Preset ${new Date().toLocaleTimeString()}`);
  if (!name) return;
  const p = {
    name: name.slice(0, 36),
    a: parseFloat(document.getElementById('aGain').value),
    b: parseFloat(document.getElementById('bGain').value),
    tone: parseFloat(document.getElementById('tone').value),
    motion: parseFloat(document.getElementById('motion').value)
  };
  const presets = loadPresets();
  presets.unshift(p); // newest first
  if (presets.length > 12) presets.pop();
  savePresets(presets);
  renderPresets();
}

function applyPreset(i) {
  const presets = loadPresets();
  if (!presets[i]) return;
  const p = presets[i];
  document.getElementById('aGain').value = p.a;
  document.getElementById('bGain').value = p.b;
  document.getElementById('tone').value = p.tone;
  document.getElementById('motion').value = p.motion;
  updateLabels();
  if (audioCtx && audioCtx._nodes) {
    audioCtx._nodes.aGainNode.gain.setTargetAtTime(p.a, audioCtx.currentTime, 0.02);
    audioCtx._nodes.bGainNode.gain.setTargetAtTime(p.b, audioCtx.currentTime, 0.02);
    aFilter.frequency.setTargetAtTime(p.tone, audioCtx.currentTime, 0.02);
    bFilter.frequency.setTargetAtTime(p.tone * 2, audioCtx.currentTime, 0.02);
  }
}

function deletePreset(i) {
  const presets = loadPresets();
  if (!presets[i]) return;
  if (!confirm(`Delete preset "${presets[i].name}"?`)) return;
  presets.splice(i, 1);
  savePresets(presets);
  renderPresets();
}

/* Controls wiring */
function wireControls() {
  document.getElementById('start').addEventListener('click', () => {
    if (!running) startEngine(); else stopEngine();
  });

  document.getElementById('savePreset').addEventListener('click', saveCurrentPreset);

  ['aGain','bGain','tone','motion'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('input', () => {
      updateLabels();
      if (!audioCtx) return;
      const nodes = audioCtx._nodes || {};
      if (id === 'aGain' && nodes.aGainNode) nodes.aGainNode.gain.setTargetAtTime(parseFloat(el.value), audioCtx.currentTime, 0.02);
      if (id === 'bGain' && nodes.bGainNode) nodes.bGainNode.gain.setTargetAtTime(parseFloat(el.value), audioCtx.currentTime, 0.02);
      if (id === 'tone') {
        const v = parseFloat(el.value);
        if (aFilter) aFilter.frequency.setTargetAtTime(v, audioCtx.currentTime, 0.02);
        if (bFilter) bFilter.frequency.setTargetAtTime(v * 2, audioCtx.currentTime, 0.02);
      }
    });
  });

  document.querySelectorAll('.mood').forEach(btn => {
    btn.addEventListener('click', () => {
      const a = btn.dataset.a, b = btn.dataset.b, tone = btn.dataset.tone, motion = btn.dataset.motion;
      document.getElementById('aGain').value = a;
      document.getElementById('bGain').value = b;
      document.getElementById('tone').value = tone;
      document.getElementById('motion').value = motion;
      updateLabels();
      if (audioCtx && audioCtx._nodes) {
        audioCtx._nodes.aGainNode.gain.setTargetAtTime(parseFloat(a), audioCtx.currentTime, 0.02);
        audioCtx._nodes.bGainNode.gain.setTargetAtTime(parseFloat(b), audioCtx.currentTime, 0.02);
        aFilter.frequency.setTargetAtTime(parseFloat(tone), audioCtx.currentTime, 0.02);
        bFilter.frequency.setTargetAtTime(parseFloat(tone) * 2, audioCtx.currentTime, 0.02);
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  updateLabels();
  wireControls();
  renderPresets();
});
