// the engine, road and tyres share a master so muting also silences impacts.
export function createAudio(button, signal) {
  let audio,
    output,
    motor,
    bass,
    engine,
    road,
    tyres,
    bump,
    lastImpact = 0;
  let enabled = true;
  function init() {
    audio = new AudioContext();
    output = audio.createGain();
    output.gain.value = 0;
    output.connect(audio.destination);
    const gain = (target = output) => {
      const node = audio.createGain();
      node.gain.value = 0;
      node.connect(target);
      return node;
    };
    const filter = (type, frequency, target) => {
      const node = audio.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.connect(target);
      return node;
    };
    engine = gain();
    const exhaust = filter("lowpass", 360, engine);
    function oscillator(type) {
      const source = audio.createOscillator();
      source.type = type;
      source.connect(exhaust);
      source.start();
      return source;
    }
    motor = oscillator("triangle");
    bass = oscillator("sine");
    const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    function noiseBand(type, hz, q) {
      const volume = gain();
      const band = filter(type, hz, volume);
      band.Q.value = q;
      noise.connect(band);
      return volume.gain;
    }
    road = noiseBand("lowpass", 620, 0.5);
    tyres = noiseBand("bandpass", 1440, 9);
    bump = noiseBand("lowpass", 195, 1.6);
    noise.start();
  }
  function update(p) {
    if (!audio || !p || !enabled) return;
    const now = audio.currentTime;
    const speed = Math.abs(p.speed);
    const gear = speed < 9 ? 1 : speed < 16 ? 0.72 : speed < 24 ? 0.53 : 0.42;
    const pitch = 48 + speed * gear * 10;
    motor.frequency.setTargetAtTime(pitch, now, 0.085);
    bass.frequency.setTargetAtTime(pitch * 0.5, now, 0.075);
    engine.gain.setTargetAtTime(p.walking ? 0 : 0.024 + Math.min(0.042, speed * 0.0035), now, 0.07);
    road.setTargetAtTime(p.walking ? 0 : Math.min(0.24, speed * 0.008), now, 0.15);
    tyres.setTargetAtTime(p.slip > 0.18 ? p.slip * 0.32 : 0, now, 0.045);
    if (p.impact > lastImpact + 0.12) {
      bump.cancelScheduledValues(now);
      bump.setValueAtTime(p.impact * 1.8, now);
      bump.exponentialRampToValueAtTime(0.001, now + 0.26);
    }
    lastImpact = p.impact;
  }
  function activate(pose) {
    if (!enabled || !window.AudioContext || document.hidden) return;
    if (!audio) init();
    if (audio.state === "suspended") audio.resume().catch(() => {});
    output.gain.setTargetAtTime(0.78, audio.currentTime, 0.03);
    update(pose);
  }
  function toggle(pose) {
    enabled = !enabled;
    button.setAttribute("aria-pressed", String(enabled));
    button.title = enabled ? "Mute sound" : "Enable sound";
    if (enabled) activate(pose);
    else if (audio) output.gain.setTargetAtTime(0, audio.currentTime, 0.016);
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!audio) return;
      if (document.hidden) audio.suspend().catch(() => {});
      else if (enabled) audio.resume().catch(() => {});
    },
    { signal },
  );
  signal.addEventListener("abort", () => audio?.close());
  return { activate, update, toggle };
}
