// The feel of a pop: a light haptic tap and a soft pop sound, each only if switched on in Settings.

let audio: AudioContext | null = null;
let iosSwitch: HTMLLabelElement | null = null;

/**
 * iPhone Safari has no vibration API, but since iOS 18 flipping a native switch control gives a
 * light system tap. So on iPhone we keep a hidden switch on the page and flip it on each pop.
 * It only works inside a tap, which is when pops happen.
 */
function iPhoneTap() {
  if (!iosSwitch) {
    iosSwitch = document.createElement("label");
    iosSwitch.setAttribute("aria-hidden", "true");
    iosSwitch.style.cssText = "position:fixed;left:-100px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    iosSwitch.appendChild(input);
    document.body.appendChild(iosSwitch);
  }
  iosSwitch.click();
}

/** Whether this device can give a tap feel: Android-style vibration, or an iPhone on iOS 18+ */
export const canTapFeel = () => typeof navigator !== "undefined" && (typeof navigator.vibrate === "function" || /iPhone|iPad|iPod/.test(navigator.userAgent));

export function popFeel(o: { sound: boolean; haptics: boolean }) {
  if (o.haptics) {
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(12);
      else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) iPhoneTap();
    } catch { /* not supported */ }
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
