/* script.js - Commit 2: add Web Audio engine, sliders, start/stop, motion */
let audioCtx = null;
let masterGain, aGainNode, bGainNode, aFilter, bFilter, lfoOsc;
let running = false;
let animationHandle = null;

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

  // Layer A: detuned saw + gentle lowpass
  const oscA1 = audioCtx.createOscillator();
  const oscA2 = audioCtx.createOscillator();
  oscA1.type = 'saw';
  oscA2.type = 'saw';
  oscA1.frequency.value = 110; // base
  oscA2.frequency.value = 110 * 1.005; // slight detune

  aFilter = audioCtx.createBiquadFilter();
  aFilter.type = 'lowpass';
  aFilter.frequency.value = 420;

  aGainNode = audioCtx.createGain();
  aGainNode.gain.value = 0.6;

  oscA1.connect(aFilter);
  oscA2.connect(aFilter);
  aFilter.connect(aGainNode);
  aGainNode.connect(masterGain);

  oscA1.start();
  oscA2.start();

  // Layer B: triangle with slower motion
  const oscB = audioCtx.createOscillator();
  oscB.type = 'triangle';
  oscB.frequency.value = 220;

  bFilter = audioCtx.createBiquadFilter();
  bFilter.type = 'lowpass';
  bFilter.frequency.value = 800;

  bGainNode = audioCtx.createGain();
  bGainNode.gain.value = 0.4;

  oscB.connect(bFilter);
  bFilter.connect(bGainNode);
  bGainNode.connect(masterGain);
  oscB.start();

  // LFO for motion (we'll implement manual JS LFO to allow easy param control)
  lfoOsc = { phase: 0 };

  // expose some nodes for adjustment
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
  // increment phase
  lfoOsc.phase += 0.01 + motion * 0.06;
  if (lfoOsc.phase > Math.PI * 2) lfoOsc.phase -= Math.PI * 2;
  const lfo = (Math.sin(lfoOsc.phase) + 1) / 2; // 0..1

  // modulate filters
  const aCut = baseTone + lfo * 800 * motion;
  const bCut = baseTone * 2 + (1 - lfo) * 1000 * motion;
  if (aFilter) aFilter.frequency.setTargetAtTime(aCut, audioCtx.currentTime, 0.02);
  if (bFilter) bFilter.frequency.setTargetAtTime(bCut, audioCtx.currentTime, 0.02);

  // keep the loop going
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

function wireControls() {
  document.getElementById('start').addEventListener('click', () => {
    if (!running) startEngine(); else stopEngine();
  });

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
      // motion affects visual and LFO speed; audio LFO uses motion each tick
    });
  });

  // mood buttons
  document.querySelectorAll('.mood').forEach(btn => {
    btn.addEventListener('click', () => {
      const a = btn.dataset.a, b = btn.dataset.b, tone = btn.dataset.tone, motion = btn.dataset.motion;
      document.getElementById('aGain').value = a;
      document.getElementById('bGain').value = b;
      document.getElementById('tone').value = tone;
      document.getElementById('motion').value = motion;
      updateLabels();
      // apply immediately if running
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
});
