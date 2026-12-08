


const micButton = document.getElementById('voice-mic');
const closeButton = document.getElementById('voice-close');
const settingsButton = document.getElementById('voice-settings');
const statusText = document.getElementById('voice-status');

const SPEECH_LEVEL = 0.02; 
const END_SILENCE_MS = 1200; 
const NO_SPEECH_MS = 6000; 
const MAX_LISTEN_MS = 15000;

let session = 0;
let stream = null;
let recorder = null;
let chunks = [];
let audioContext = null;
let monitor = null;
let cancelled = false;

function setState(state, text) {
  document.body.dataset.state = state;
  statusText.textContent = text || '';
  micButton.setAttribute('aria-label', state === 'listening' ? 'Stop listening' : 'Start listening');
  micButton.title = text || '';
}

function releaseAudio() {
  if (monitor) clearInterval(monitor);
  monitor = null;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  if (audioContext) audioContext.close().catch(() => {});
  audioContext = null;
}

function stopRecording() {
  if (monitor) clearInterval(monitor);
  monitor = null;
  if (recorder && recorder.state === 'recording') recorder.stop();
}

function cancel() {
  cancelled = true;
  session += 1;
  stopRecording();
  releaseAudio();
  setState('idle', '');
}

function closeBar() {
  cancel();
  window.voiceBar?.close();
}


function watchLevels(id) {
  audioContext = new AudioContext();
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 1024;
  audioContext.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const started = Date.now();
  let heardSpeech = false;
  let quietSince = 0;

  monitor = setInterval(() => {
    if (id !== session) return;
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const value of samples) sum += value * value;
    const level = Math.sqrt(sum / samples.length);
    const now = Date.now();

    if (level >= SPEECH_LEVEL) {
      heardSpeech = true;
      quietSince = 0;
    } else if (heardSpeech) {
      quietSince = quietSince || now;
      if (now - quietSince >= END_SILENCE_MS) stopRecording();
    }
    if (!heardSpeech && now - started >= NO_SPEECH_MS) closeBar();
    else if (now - started >= MAX_LISTEN_MS) stopRecording();
  }, 100);
}

async function startListening() {
  if (document.body.dataset.state === 'listening' || document.body.dataset.state === 'working') return;
  cancelled = false;
  const id = ++session;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (_) {
    setState('idle', 'I could not access the microphone.');
    setTimeout(() => window.voiceBar?.close(), 1500);
    return;
  }
  if (id !== session) {
    releaseAudio();
    return;
  }

  chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data && event.data.size) chunks.push(event.data);
  });
  recorder.addEventListener('stop', () => finish(id));
  recorder.start();
  setState('listening', 'Listening…');
  watchLevels(id);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}


function encodeWav(audioBuffer) {
  const samples = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const dataSize = samples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);
  const channel = audioBuffer.getChannelData(0);
  let offset = 44;
  for (let i = 0; i < samples; i += 1) {
    const sample = Math.max(-1, Math.min(1, channel[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return buffer;
}

async function finish(id) {
  const recorded = chunks;
  chunks = [];
  releaseAudio();
  if (cancelled || id !== session) return;
  if (!recorded.length) {
    closeBar();
    return;
  }

  setState('working', 'Working on it…');
  let text = '';
  try {
    const blob = new Blob(recorded, { type: recorded[0].type || 'audio/webm' });
    const decoder = new AudioContext();
    const audio = await decoder.decodeAudioData(await blob.arrayBuffer());
    decoder.close().catch(() => {});
    const result = await window.voiceBar.transcribe(arrayBufferToBase64(encodeWav(audio)), 'audio/wav');
    text = result && typeof result.text === 'string' ? result.text.trim() : '';
  } catch (_) {
    text = '';
  }
  if (id !== session) return;

  if (text) {
    setState('idle', '');
    window.voiceBar.submit(text);
  } else {
    setState('idle', "I didn't catch that.");
    setTimeout(() => {
      if (id === session) closeBar();
    }, 1500);
  }
}

micButton.addEventListener('click', () => {
  const state = document.body.dataset.state;
  if (state === 'listening') stopRecording();
  else if (state !== 'working') startListening();
});
closeButton.addEventListener('click', closeBar);
settingsButton.addEventListener('click', () => {
  cancel();
  window.voiceBar?.openSettings();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeBar();
});

window.voiceBar?.onStart(() => {
  
  const bar = document.querySelector('.bar');
  bar.style.animation = 'none';
  void bar.offsetWidth;
  bar.style.animation = '';
  startListening();
});
window.voiceBar?.onStop(() => cancel());
