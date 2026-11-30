// Tiny procedural sounds for Emberfall: every effect is a short WebAudio oscillator
// burst, so the game ships no audio files and loads nothing over the network.
export function createAudio() {
  let ctx = null;
  const ensure = () => {
    if (ctx) return ctx;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    } catch {
      return null;
    }
    return ctx;
  };
  const tone = (freq, dur, type, vol, slideTo) => {
    const ac = ensure();
    if (!ac) return;
    try {
      if (ac.state === 'suspended') void ac.resume();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  };
  return {
    chop: () => tone(180, 0.09, 'square', 0.08, 90),
    pickup: () => tone(660, 0.12, 'sine', 0.1, 990),
    hit: () => tone(140, 0.12, 'sawtooth', 0.12, 60),
    hurt: () => tone(220, 0.25, 'sawtooth', 0.14, 70),
    craft: () => { tone(520, 0.1, 'triangle', 0.1); setTimeout(() => tone(780, 0.14, 'triangle', 0.1), 90); },
    eat: () => tone(440, 0.1, 'sine', 0.08, 620),
    wolf: () => tone(90, 0.5, 'sawtooth', 0.1, 160),
    win: () => { tone(523, 0.2, 'triangle', 0.1); setTimeout(() => tone(659, 0.2, 'triangle', 0.1), 180); setTimeout(() => tone(784, 0.35, 'triangle', 0.1), 360); },
  };
}
