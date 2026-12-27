"use client";

// Microphone and speaker, for the voice button. Nothing here knows about deals.

const RATE = 16_000;

export async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error("The mic only works on a secure address (https) or on this computer. You can still use the buttons.");
  const stream = await navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    .catch((e: DOMException) => {
      throw new Error(
        e.name === "NotAllowedError" ? "The mic is blocked. Please allow it in your browser's site settings, then try again." : "We couldn't find a mic on this device.",
      );
    });
  const context = new AudioContext();
  await context.resume();
  return { stream, context, close: () => (stream.getTracks().forEach((t) => t.stop()), void context.close().catch(() => {})) };
}
export type Mic = Awaited<ReturnType<typeof openMic>>;

/** Records until the person stops speaking. Returns WAV as base64, or null if nobody spoke. */
export async function listen(mic: Mic, opts: { maxMs: number; startMs: number; stop: AbortSignal }): Promise<string | null> {
  const source = mic.context.createMediaStreamSource(mic.stream);
  const meter = mic.context.createAnalyser();
  meter.fftSize = 1024;
  source.connect(meter);
  const recorder = new MediaRecorder(mic.stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const stopped = new Promise((r) => (recorder.onstop = r));
  recorder.start();

  const samples = new Float32Array(meter.fftSize);
  const began = performance.now();
  const recent: number[] = [];
  let loudMs = 0;
  let lastLoud = 0;
  await new Promise<void>((done) => {
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples);
      const level = Math.sqrt(samples.reduce((n, x) => n + x * x, 0) / samples.length);
      // The quieter moments of the last 3 seconds show how noisy the room is.
      recent.push(level);
      if (recent.length > 60) recent.shift();
      const room = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 8)];
      const now = performance.now();
      if (level > Math.max(0.012, room * 2.5)) {
        loudMs += 50;
        lastLoud = now;
      }
      const spoke = loudMs >= 150;
      if (opts.stop.aborted || now - began > opts.maxMs || (spoke ? now - lastLoud > 1400 : now - began > opts.startMs)) {
        clearInterval(timer);
        done();
      }
    }, 50);
  });
  recorder.stop();
  await stopped;
  source.disconnect();
  if (loudMs < 150) return null;
  const audio = await mic.context.decodeAudioData(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer());
  return toWav(audio);
}

async function toWav(audio: AudioBuffer): Promise<string> {
  const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * RATE), RATE);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  const pcm = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 0x7fff, true));
  const url = await new Promise<string>((done) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.readAsDataURL(new Blob([view]));
  });
  return url.slice(url.indexOf(",") + 1);
}

let speaking: SpeechSynthesisUtterance | null = null; // kept, or some browsers drop it half way
const silentVoices = new Set<string>();
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Best voice first: a natural Indian English one, then one stored on this device, which needs no internet. */
async function voicesToTry() {
  const synth = window.speechSynthesis;
  for (let i = 0; i < 10 && !synth.getVoices().length; i++) await pause(100); // the list loads late
  const all = synth.getVoices().filter((v) => !silentVoices.has(v.voiceURI));
  const lang = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-");
  const picks = [all.find((v) => lang(v) === "en-IN"), all.find((v) => v.localService && lang(v).startsWith("en")), all.find((v) => lang(v).startsWith("en"))];
  return [...new Set([...picks.filter((v) => v !== undefined), null])];
}

function sayWith(voice: SpeechSynthesisVoice | null, text: string, stop: AbortSignal): Promise<"done" | "silent" | "blocked"> {
  const synth = window.speechSynthesis;
  return new Promise((resolve) => {
    const words = (speaking = new SpeechSynthesisUtterance(text));
    words.voice = voice;
    words.lang = voice?.lang ?? "en-IN";
    words.rate = 1.12;
    let started = false;
    const end = (how: "done" | "silent" | "blocked") => {
      clearTimeout(notStarted);
      clearTimeout(tooLong);
      stop.removeEventListener("abort", skip);
      words.onstart = words.onend = words.onerror = null;
      if (synth.speaking || synth.pending) synth.cancel();
      resolve(how);
    };
    const skip = () => end("done");
    const notStarted = setTimeout(() => end("silent"), 1800);
    const tooLong = setTimeout(() => end("done"), 5000 + text.length * 110); // some browsers never say they have finished
    words.onstart = () => {
      started = true;
      clearTimeout(notStarted);
    };
    words.onend = () => end(started ? "done" : "silent");
    words.onerror = (e) => end(e.error === "not-allowed" ? "blocked" : started ? "done" : "silent"); // blocked until the page is touched once
    stop.addEventListener("abort", skip);
    synth.resume();
    synth.speak(words);
  });
}

/** Says something aloud and waits until it is finished, so the mic never hears the app itself. False if no voice worked. */
export async function speak(text: string, stop: AbortSignal): Promise<boolean> {
  const synth = window.speechSynthesis;
  if (!text || stop.aborted) return true;
  if (!synth) return false;
  if (synth.speaking || synth.pending) {
    synth.cancel();
    await pause(80); // speaking straight after a cancel is silently dropped in Chrome and Edge
  }
  for (const voice of await voicesToTry()) {
    if (stop.aborted) return true;
    const how = await sayWith(voice, text, stop);
    if (how !== "silent") return how === "done";
    if (voice) silentVoices.add(voice.voiceURI);
    await pause(80);
  }
  return false;
}

let tones: AudioContext | null = null;
/** A short sound: rising when it starts listening, falling when it stops. */
export function chime(up: boolean) {
  try {
    tones ??= new AudioContext();
    void tones.resume();
    (up ? [660, 880] : [660, 440]).forEach((hz, i) => {
      const at = tones!.currentTime + i * 0.09;
      const osc = tones!.createOscillator();
      const vol = tones!.createGain();
      osc.frequency.value = hz;
      vol.gain.setValueAtTime(0.12, at);
      vol.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
      osc.connect(vol).connect(tones!.destination);
      osc.start(at);
      osc.stop(at + 0.13);
    });
  } catch {}
}
