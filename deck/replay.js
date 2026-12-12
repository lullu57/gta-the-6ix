import { runRecording } from "./run-recording.js";
import { clock } from "./sprint.js";

// replay only changes the rendered scene. the driver stays stopped at the finish.
export function createReplay(view, controls, rivals) {
  const ui = document.createElement("section");
  ui.hidden = true;
  ui.className = "replay";
  ui.setAttribute("aria-label", "Event replay");
  ui.innerHTML = `<header><b>REPLAY</b><strong></strong><span></span></header>
    <input aria-label="Replay position" type="range" step="1">
    <div><button type="button" class="playback">Pause</button>
      <button type="button" class="speed-up" aria-label="Playback speed">1×</button>
      <time></time>
      <button type="button" class="end-replay">Results</button>
    </div>`;
  view.append(ui);
  const el = (s) => ui.querySelector(s);
  const scrub = el("input"),
    readout = el("time"),
    speed = el("header span"),
    play = el(".playback"),
    rate = el(".speed-up");
  const rates = [1, 2, 4, 8, 0.5];
  let tape,
    tick = 0,
    last = 0,
    paused = false,
    index = 0;
  function pause(on) {
    paused = on;
    play.textContent = on ? "Play" : "Pause";
    last = 0;
    controls.schedule();
  }
  function seek(t) {
    tick = t;
    controls.resetCamera();
    pause(true);
  }
  scrub.oninput = () => seek(scrub.valueAsNumber);
  play.onclick = () => {
    if (tick >= tape.end) seek(tape.start);
    pause(!paused);
  };
  rate.onclick = () => {
    index = (index + 1) % rates.length;
    rate.textContent = rates[index] + "×";
    if (tick < tape.end) pause(false);
  };
  el(".end-replay").onclick = close;
  function watch() {
    if (!tape || tape.end <= tape.start) return;
    view.dataset.replay = "true";
    ui.hidden = false;
    index = 0;
    rate.textContent = "1×";
    scrub.min = tape.start;
    scrub.max = tape.end;
    seek(tape.start);
    pause(false);
    controls.focus();
  }
  function close() {
    if (ui.hidden) return;
    ui.hidden = true;
    delete view.dataset.replay;
    controls.resetCamera();
    controls.focus();
    controls.schedule();
  }
  function frame(now) {
    if (ui.hidden) return;
    const elapsed = paused || !last ? 0 : Math.min(0.1, (now - last) * 0.001) * rates[index];
    last = now;
    tick = Math.min(tape.end, tick + elapsed * 60);
    if (tick >= tape.end && !paused) pause(true);
    const shot = tape.sample(tick);
    rivals.replay(shot, elapsed);
    scrub.value = Math.round(tick);
    const text = clock(tick) + " / " + clock(tape.end);
    if (text !== readout.textContent) readout.textContent = text;
    const kmh = Math.round(Math.abs(shot.pose.speed) * 3.6) + " km/h";
    if (speed.textContent !== kmh) speed.textContent = kmh;
    return shot;
  }
  return {
    watch,
    close,
    frame,
    get active() {
      return !ui.hidden;
    },
    get playing() {
      return !ui.hidden && !paused;
    },
    reset(course) {
      close();
      tape = course ? runRecording() : null;
      if (course) el("strong").textContent = course.name;
    },
    record(run, pose, cars, hour, broken, parked) {
      if (run.phase === "grid") return;
      tape.capture(
        run.elapsed,
        pose,
        cars || [],
        hour,
        controls.weather(),
        broken,
        parked,
        run.phase === "complete",
      );
    },
    key(e) {
      if (e.key === "Escape") close();
      else if (e.code === "Space") {
        e.preventDefault();
        play.click();
      } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        e.preventDefault();
        seek(Math.max(tape.start, Math.min(tape.end, tick + (e.code === "ArrowLeft" ? -300 : 300))));
      } else if (e.code === "KeyC") view.querySelector(".camera").click();
    },
  };
}
