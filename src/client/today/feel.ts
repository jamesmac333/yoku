// The feel of a pop: a light haptic tap and a soft pop sound, each only if switched on in Settings.

let audio: AudioContext | null = null;

export function popFeel(o: { sound: boolean; haptics: boolean }) {
  if (o.haptics) {
    try { navigator.vibrate?.(12); } catch { /* not supported */ }
  }
  if (!o.sound) return;
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    // A short burst of noise through a band-pass filter, with a quick drop in pitch: a bubble-wrap pop
    const len = Math.floor(audio.sampleRate * 0.06);
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const noise = audio.createBufferSource();
    noise.buffer = buf;
    const band = audio.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.setValueAtTime(1800, t);
    band.frequency.exponentialRampToValueAtTime(600, t + 0.06);
    band.Q.value = 1.2;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    noise.connect(band).connect(gain).connect(audio.destination);
    noise.start(t);
  } catch { /* audio not available */ }
}

export function prefersCalm(reducedMotionSetting: boolean): boolean {
  return reducedMotionSetting || (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
}
