// the engine, road and tyres share a master so muting also silences impacts.
export function createAudio(button, signal) {
  let audio,
    output,
    motor,
    exhaust,
    whine,
    metal,
    shatter,
    intake,
    bass,
    engine,
    road,
    tyres,
    bump,
    hum,
    electric,
    rolling,
    lastImpact = 0;
  let enabled = true;
  let paused = false;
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
    exhaust = filter("lowpass", 360, engine);
    function oscillator(type) {
      const source = audio.createOscillator();
      source.type = type;
      source.connect(exhaust);
      source.start();
      return source;
    }
    motor = oscillator("triangle");
    bass = oscillator("sine");
    whine = oscillator("triangle");
    const firing = audio.createPeriodicWave(
      new Float32Array(9),
      Float32Array.from([0, 0.92, 0.24, 0.16, 0.08, 0.12, 0.06, 0.04, 0.02]),
    );
    motor.setPeriodicWave(firing);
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
    metal = noiseBand("bandpass", 1720, 2.4);
    shatter = noiseBand("highpass", 3600, 0.8);
    intake = noiseBand("bandpass", 430, 1);
    rolling = noiseBand("bandpass", 730, 1.4);
    hum = gain();
    electric = audio.createOscillator();
    electric.type = "triangle";
    electric.connect(hum);
    electric.start();
    noise.start();
  }
  function update(p) {
    if (!audio || !p || !enabled) return;
    const now = audio.currentTime;
    const speed = Math.abs(p.speed);
    if (p.verticalSpeed !== undefined) {
      // two blade passes per revolution, a separate low engine note and rushing air.
      const pitch = p.jet ? 62 + 115 * p.throttle : 40 + 60 * p.throttle + Math.min(1, speed / 90) * 5;
      motor.frequency.setTargetAtTime(pitch, now, 0.16);
      bass.frequency.setTargetAtTime(pitch * 0.5, now, 0.18);
      whine.frequency.setTargetAtTime(pitch * (p.jet ? 4.04 : 2.012), now, 0.12);
      exhaust.frequency.setTargetAtTime(p.jet ? 480 + 870 * p.throttle : 205 + 460 * p.throttle, now, 0.18);
      engine.gain.setTargetAtTime(
        p.state === 5 ? 0 : p.jet ? 0.009 + 0.014 * p.throttle : 0.015 + 0.032 * p.throttle,
        now,
        0.13,
      );
      road.setTargetAtTime(Math.min(0.22, speed * 0.0038), now, 0.2);
      intake.setTargetAtTime((p.jet ? 0.18 : 0.09) * p.throttle, now, 0.1);
      tyres.setTargetAtTime(0, now, 0.05);
      lastImpact = 0;
      return;
    }
    // four-stroke firing rate and intake resonate differently in each cabin.
    const sport = p.vehicle === "gt",
      suv = p.vehicle === "trail";
    const pitch = Math.max(28, (p.rpm * (sport ? 8 : suv ? 4 : 6)) / 120);
    const load = p.throttle;
    motor.frequency.setTargetAtTime(pitch, now, 0.034);
    bass.frequency.setTargetAtTime(pitch * 0.5, now, 0.04);
    whine.frequency.setTargetAtTime(pitch * (sport ? 1.498 : suv ? 2.007 : 0.991), now, 0.055);
    exhaust.frequency.setTargetAtTime(
      (suv ? 155 : 230) + pitch * 1.1 + load * (sport ? 585 : 410),
      now,
      0.058,
    );
    engine.gain.setTargetAtTime(p.walking ? 0 : 0.011 + 0.021 * load + (0.014 * p.rpm) / 7400, now, 0.065);
    intake.setTargetAtTime(p.walking ? 0 : load * (0.065 + 0.000016 * p.rpm), now, 0.06);
    road.setTargetAtTime(p.walking ? 0 : Math.min(0.24, speed * 0.008), now, 0.15);
    tyres.setTargetAtTime(p.slip > 0.18 && speed > 2 ? p.slip * 0.34 : 0, now, 0.045);
    if (p.impact > lastImpact + 0.12) {
      bump.cancelScheduledValues(now);
      bump.setValueAtTime(p.impact * 1.8, now);
      bump.exponentialRampToValueAtTime(0.001, now + 0.26);
    }
    lastImpact = p.impact;
  }
  function activate(pose) {
    if (!enabled || paused || !window.AudioContext || document.hidden) return;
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
  function syncAudio() {
    if (!audio) return;
    if (paused || document.hidden) audio.suspend().catch(() => {});
    else if (enabled) audio.resume().catch(() => {});
  }
  function setPaused(value) {
    paused = value;
    syncAudio();
  }
  document.addEventListener("visibilitychange", syncAudio, { signal });
  signal.addEventListener("abort", () => audio?.close());
  function tone(frequency, level, start, duration, kind = "sine") {
    const gain = audio.createGain();
    gain.connect(output);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    const source = audio.createOscillator();
    source.type = kind;
    source.frequency.value = frequency;
    source.connect(gain);
    source.start(start);
    source.stop(start + duration + 0.02);
  }
  function countdown(go) {
    if (!enabled || !audio) return;
    tone(go ? 1050 : 525, 0.057, audio.currentTime, go ? 0.55 : 0.18);
  }
  function beep(finish) {
    if (!enabled || !audio) return;
    const notes = finish ? [440, 554, 659, 880] : [680, 910];
    notes.forEach((note, i) => tone(note, 0.044, audio.currentTime + i * 0.085, 0.25));
  }
  function crash(p) {
    if (!enabled || !audio) return;
    const now = audio.currentTime;
    const energy = Math.min(1, 0.25 + Math.abs(p.speed) * 0.044);
    for (const [param, level, length] of [
      [metal, 0.85, 0.33],
      [shatter, 0.2, 0.48],
      [bump, 1.8, 0.17],
    ]) {
      param.cancelScheduledValues(now);
      param.setValueAtTime(level * energy, now);
      param.exponentialRampToValueAtTime(0.0001, now + length);
    }
    for (const [i, hz] of [132, 289, 523, 1137].entries()) {
      tone(hz, (0.09 * energy) / (i + 1), now, 0.66, "triangle");
      tone(hz * 1.3, (0.042 * energy) / (i + 1), now + 0.32, 0.36);
    }
  }
  function bell(distance) {
    if (!enabled || !audio) return;
    const gain = 0.046 / (1 + distance / 14);
    for (const delay of [0, 0.235]) {
      const at = audio.currentTime + delay;
      for (const [frequency, multiplier] of [
        [835, 1],
        [1247, 0.38],
        [1950, 0.26],
        [2917, 0.16],
      ]) {
        tone(frequency, gain * multiplier, at, 0.89);
      }
    }
  }
  function rail(speed, distance) {
    if (!audio || !enabled) return;
    const now = audio.currentTime;
    const proximity = Math.max(0, 1 - distance / 105) ** 2;
    electric.frequency.setTargetAtTime(108 + speed * 23, now, 0.22);
    hum.gain.setTargetAtTime(proximity * (0.002 + speed * 0.0014), now, 0.13);
    rolling.setTargetAtTime(proximity * speed * 0.009, now, 0.16);
  }
  return { activate, update, toggle, crash, beep, countdown, bell, rail, setPaused };
}
