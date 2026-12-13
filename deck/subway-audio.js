// synthetic train sound. pitch follows wheel speed, while the motor blends
// with two filtered bands from the same loop of noise.
export function subwayAudio() {
  let context, master, low, high, fan, motor, motorGain, lastTime;
  function initialize() {
    context = new AudioContext();
    document.addEventListener("visibilitychange", mute);
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    function gain(node) {
      const g = context.createGain();
      g.gain.value = 0;
      node.connect(g);
      g.connect(master);
      return g.gain;
    }
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const track = buffer.getChannelData(0);
    for (let i = 0; i < track.length; i++) track[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    function band(frequency, q) {
      const f = context.createBiquadFilter();
      f.frequency.value = frequency;
      f.Q.value = q;
      f.type = "bandpass";
      noise.connect(f);
      return gain(f);
    }
    low = band(128, 0.76);
    high = band(2150, 1.34);
    fan = band(460, 0.8);
    noise.start();
    motor = context.createOscillator();
    motor.type = "triangle";
    motorGain = gain(motor);
    motor.start();
  }

  function chime(notes) {
    notes.forEach((pitch, i) => {
      const start = context.currentTime + i * 0.267;
      const voice = context.createOscillator(),
        volume = context.createGain();
      voice.frequency.value = pitch;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.062, start + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.74);
      voice.connect(volume);
      volume.connect(master);
      voice.start(start);
      voice.stop(start + 0.78);
    });
  }

  function play(t, velocity, door, onboard, level) {
    const last = lastTime;
    lastTime = t;
    if (!level || document.hidden) {
      mute();
      return;
    }
    if (!context) {
      if (!globalThis.AudioContext || navigator.userActivation?.hasBeenActive === false) return;
      try {
        initialize();
      } catch {
        dispose();
        return;
      }
    }
    const now = context.currentTime,
      v = Math.min(1, velocity / 19.4);
    const hiss = 4 * door * (1 - door);
    master.gain.setTargetAtTime((onboard ? 0.72 : 1) * level, now, 0.07);
    fan.setTargetAtTime(0.029, now, 0.12);
    low.setTargetAtTime(0.66 * v + 0.018, now, 0.05);
    high.setTargetAtTime(0.04 * v + 0.063 * hiss, now, 0.037);
    motor.frequency.setTargetAtTime(76 + velocity * 14.8, now, 0.09);
    motorGain.setTargetAtTime(0.02 * Math.sqrt(v), now, 0.082);
    // toronto rocket opening g, closing g-e-c, transcribed by the trha.
    if (last < 0.33 && t >= 0.33) chime([784]);
    if (last < 7.96 && t >= 7.96) chime([784, 659.25, 523.25]);
  }
  function mute() {
    if (master) master.gain.setTargetAtTime(0, context.currentTime, 0.015);
  }
  function dispose() {
    document.removeEventListener("visibilitychange", mute);
    context?.close().catch(() => {});
    lastTime = undefined;
    context = master = null;
  }
  return { play, mute, dispose };
}
