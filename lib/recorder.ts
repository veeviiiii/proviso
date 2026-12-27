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

/** Says something aloud and waits until it is finished, so the mic never hears the app itself. */
export function speak(text: string, stop: AbortSignal): Promise<void> {
  const synth = window.speechSynthesis;
  if (!synth || stop.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    synth.cancel();
    const words = new SpeechSynthesisUtterance(text);
    words.lang = "en-IN";
    const voices = synth.getVoices();
    words.voice = voices.find((v) => v.lang.replace("_", "-") === "en-IN") ?? null;
    const timer = setTimeout(finish, 3000 + text.length * 100); // some browsers never say they have finished
    function finish() {
      clearTimeout(timer);
      stop.removeEventListener("abort", finish);
      synth.cancel();
      setTimeout(resolve, 250);
    }
    words.onend = words.onerror = finish;
    stop.addEventListener("abort", finish);
    synth.speak(words);
  });
}
