# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
"""Render both original Afterhours instrumentals with uv run scene/music/afterhours.py."""

import json
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
TAU = np.float32(2 * np.pi)
RADIO = Path(__file__).resolve().parents[2] / "deck" / "radio"


def clock(seconds):
    return np.arange(round(SR * seconds), dtype=np.float32) / SR


def wave(phase):
    return np.sin(TAU * phase)


def filtered(signal, frequency, kind="lowpass"):
    sos = butter(2, frequency, btype=kind, output="sos", fs=SR)
    return sosfilt(sos, signal, axis=0).astype(np.float32)


def envelope(t, attack, length, release):
    return np.minimum(1, t / attack) * np.exp(np.minimum(0, length - t) / release)


def noise(t, seed):
    return np.random.default_rng(seed).standard_normal(len(t), dtype=np.float32)


@lru_cache(maxsize=256)
def voice(patch, key, duration):
    # the synth voices use additive partials to avoid aliasing on high notes.
    t = clock(duration + (1.7 if patch == "strings" else 0.62))
    hz = 440 * 2 ** ((key - 69) / 12)
    p = t * hz
    if patch == "bass":
        p += 0.035 * (1 - np.exp(-130 * t))
        body = wave(p) + 0.34 * wave(2 * p) + 0.18 * wave(3 * p)
        attack = (0.19 * wave(5 * p) + 0.09 * wave(6 * p)) * np.exp(-19 * t)
        return np.tanh(1.45 * (body + attack)) * envelope(t, 0.004, duration, 0.027)
    if patch == "keys":
        # a soft tine attack that fades into the fundamental.
        chime = wave(2.003 * p) * (0.3 + 1.5 * np.exp(-11 * t))
        body = np.sin(TAU * p + chime) + 0.21 * wave(0.997 * p)
        return body * np.exp(-1.9 * t) * envelope(t, 0.004, duration, 0.105)
    if patch == "pluck":
        bright = np.exp(-10 * t)
        body = wave(p) + 0.4 * wave(1.004 * p) + 0.28 * wave(2.002 * p)
        snap = 0.43 * wave(3 * p) + 0.22 * wave(4 * p) + 0.09 * wave(7 * p)
        return (body + bright * snap) * np.exp(-4.7 * t) * envelope(t, 0.002, duration, 0.06)
    if patch == "strings":
        drift = 0.09 * wave(0.61 * t + key / 9)
        voices = (p + drift, p * 0.996 - drift, p * 1.004 + 0.27)
        body = sum(wave(n * v) / n for v in voices for n in range(1, 9))
        return 0.48 * filtered(body, 1850) * envelope(t, 0.145, duration, 0.31)
    # a slight scoop, then vibrato once a lead note settles.
    p = p + 0.074 * np.exp(-37 * t) + 0.035 * wave(5.2 * t) * np.minimum(1, t * 4)
    if patch == "neon":
        body = wave(p + 0.01 * wave(0.9 * t)) + 0.42 * wave(0.994 * p) + 0.25 * wave(2 * p)
        body += 0.25 * wave(3 * p) + 0.15 * wave(5.005 * p)
        return body * envelope(t, 0.027, duration, 0.096)
    body = sum(wave(v * p * n) / n for v in (0.995, 1.0, 1.005) for n in range(1, 7))
    return 0.52 * filtered(body, 2450) * envelope(t, 0.01, duration, 0.069) * np.exp(-0.84 * t)


def drum_kit(retro):
    t = clock(1.9)
    air = noise(t, 16 if retro else 11)
    hiss = filtered(air, 7900, "highpass")
    thud = wave((54 if retro else 49) * t + 2.8 * (1 - np.exp(-54 * t)) + 0.24 * (1 - np.exp(-270 * t)))
    kick = np.tanh(2.1 * thud * np.exp(-(12 if retro else 9) * t)) + 0.3 * hiss * np.exp(-190 * t)
    snap = filtered(air, [950, 7100], "bandpass")
    clap = sum(np.where(t >= s, np.exp(-160 * (t - s)), 0) for s in (0, 0.011, 0.021, 0.034))
    snare = wave(186 * t + 0.68 * (1 - np.exp(-85 * t))) * np.exp(-21 * t)
    if retro:
        # gated room on the backbeat.
        snare += 0.54 * snap * np.exp(-11 * t) + 0.19 * filtered(air, 3600) * envelope(t, 0.018, 0.146, 0.015)
    else:
        snare = 0.59 * snare + snap * (0.57 * clap + 0.35 * np.exp(-12 * t))
    hats = hiss + 0.24 * (wave(5941 * t) + wave(8521 * t) + wave(10135 * t))
    return {
        "kick": kick[:22050],
        "snare": snare[:22050],
        "hat": (hats * np.exp(-66 * t))[:6000],
        "open": (hats * np.exp(-13 * t))[:18000],
        "ride": hats * np.exp(-3.6 * t),
        "tom": (wave(115 * t + 1.46 * (1 - np.exp(-27 * t))) * np.exp(-10 * t))[:22050],
    }


class Mix:
    def __init__(self, bpm, bars, retro):
        self.beat = 60 / bpm
        self.kit = drum_kit(retro)
        frames = round((bars * 4 * self.beat + 1.55) * SR)
        self.drums, self.low, self.chords, self.melody = np.zeros((4, frames, 2), dtype=np.float32)
        self.pump = np.ones(frames, dtype=np.float32)
        self.rng = np.random.default_rng(bpm)

    def add(self, target, beat, samples, level, pan=0):
        i = round(SR * self.beat * beat)
        end = min(i + len(samples), len(target))
        if i < 0 or i >= end:
            return
        gain = level * np.sqrt([1 - pan, 1 + pan]).astype(np.float32)
        target[i:end] += samples[: end - i, None] * gain

    def hit(self, key, beat, level, pan=0):
        if key == "kick":
            i = round(SR * self.beat * beat)
            t = clock(self.beat)
            self.pump[i : i + len(t)] = 1 - 0.77 * np.exp(-11 * t)
        self.add(self.drums, beat, self.kit[key], level * self.rng.uniform(0.96, 1.04), pan)

    def note(self, patch, beat, key, length, level, pan=0):
        bus = self.low if patch == "bass" else self.chords if patch in ("strings", "keys") else self.melody
        self.add(bus, beat, voice(patch, key, length * self.beat), level, pan)

    def lift(self, beat, beats):
        t = clock(self.beat * beats)
        for side in (-1, 1):
            swell = filtered(noise(t, beat + side), [1900, 8900], "bandpass")
            self.add(self.chords, beat - beats, swell * (t / t[-1]) ** 2, 0.079, side * 0.8)
        self.hit("ride", beat, 0.18, 0.26)

    def finish(self):
        # dotted-eighth ping pong delay and a short synthetic plate.
        tail = filtered(self.melody, [270, 4100], "bandpass")
        for n, level in enumerate((0.31, 0.15, 0.074, 0.043), start=1):
            shift = round(SR * self.beat * n * 0.75)
            self.melody[shift:] += tail[:-shift, :: -1 if n % 2 else 1] * level
        send = (self.melody + 0.45 * self.chords + 0.095 * self.drums).mean(axis=1)
        t = clock(1.8)
        for i in (0, 1):
            ir = noise(t, 731 + i) * np.exp(-3.2 * t) * (t > 0.029)
            ir /= np.linalg.norm(ir)
            wet = fftconvolve(send, ir, mode="full")[: len(send)]
            self.chords[:, i] += filtered(wet, [320, 6900], "bandpass") * 0.45
        # offset stereo reflections on the synth bus, leaving the bass centered.
        spread = filtered(0.54 * self.chords + 0.38 * self.melody, 290, "highpass")
        for i, delay in enumerate((0.0117, 0.0224)):
            shift = round(delay * SR)
            self.chords[shift:, i] += spread[:-shift, 1 - i]
        gain = self.pump[:, None]
        full = self.drums + (self.low + self.chords) * gain + self.melody * (0.65 + gain * 0.35)
        full = filtered(full, 27, "highpass")
        # a broad presence shelf for phone speakers.
        shelf = butter(1, 1350, btype="highpass", fs=SR, output="sos")
        full += 0.26 * sosfilt(shelf, full, axis=0)
        full[:110] *= np.linspace(0, 1, 110)[:, None]
        full[-SR:] *= np.linspace(1, 0, SR)[:, None]
        return np.tanh(full * 0.81)


def gardiner():
    m = Mix(124, 56, False)
    # b-flat maj9, c6, d minor 9, a minor 7.
    changes = [
        (34, [53, 57, 60, 62]),
        (36, [52, 55, 57, 60]),
        (38, [53, 57, 60, 64]),
        (33, [52, 55, 60, 64]),
        (29, [53, 57, 60, 67]),
        (31, [53, 58, 62, 65]),
    ]
    # offbeat answers leave air around the long notes.
    hook = [
        [(0, 74, 0.7), (0.75, 72, 0.3), (1.5, 69, 0.8), (2.75, 65, 0.4), (3.5, 69, 0.41)],
        [(0.25, 67, 0.4), (0.75, 64, 0.37), (1.5, 67, 0.71), (2.5, 72, 0.9), (3.5, 76, 0.39)],
        [(0, 77, 0.94), (1.25, 76, 0.34), (1.75, 74, 0.7), (2.75, 72, 0.44), (3.5, 69, 0.43)],
        [(0.25, 72, 0.65), (1.25, 69, 0.36), (1.75, 67, 0.45), (2.5, 64, 0.78), (3.5, 72, 0.33)],
    ]
    for b in range(56):
        beat = 4 * b
        bridge = 32 <= b < 40
        chorus = 16 <= b < 32 or 40 <= b < 52
        fill = b in (15, 31, 39, 51)
        idx = ([4, 5, 0, 1] if bridge else [0, 1, 2, 3])[b % 4]
        root, chord = changes[idx]
        if b == 55:
            root, chord = changes[2]
            m.hit("kick", beat, 0.73)
            for i, key in enumerate(chord):
                m.note("strings", beat, key, 2.4, 0.11, i / 2 - 0.75)
            m.note("pluck", beat, 74, 2, 0.27)
            m.note("bass", beat, root, 1.6, 0.33)
            break
        for i, key in enumerate(chord):
            m.note("strings", beat, key, 3.95, 0.083 if chorus or bridge else 0.049, i / 2 - 0.75)
            for off in (0, 1.5, 2.75):
                m.note("keys", beat + off + i * 0.009, key, 0.74, 0.086, 0.33 - i * 0.22)
        if not bridge or b >= 36:
            for q in range(4):
                if not fill or q < 2:
                    m.hit("kick", beat + q, 0.774)
                    m.note("bass", beat + q + 0.36, root, 0.55, 0.385)
                    if q in (0, 2) and (chorus or b >= 4):
                        m.note("bass", beat + q + 0.77, root + 12, 0.15, 0.155)
                if q % 2:
                    m.hit("snare", beat + q + 0.009, 0.51)
                if b >= 4:
                    m.hit("open", beat + q + 0.5, 0.164, 0.19)
                    m.hit("hat", beat + q + 0.781, 0.095, -0.51)
                    if chorus:
                        m.hit("hat", beat + q + 0.252, 0.11, 0.51)
        else:
            m.note("bass", beat, root, 3.5, 0.24)
        if b in (4, 16, 32, 40, 52):
            m.lift(beat, 8)
        if fill:
            for i in range(7):
                m.hit("snare", beat + 2 + i / 4, 0.13 + i * 0.047, 0.45 - i * 0.15)
        if 8 <= b < 16 or 24 <= b < 32 or bridge or 44 <= b < 52:
            for i, pos in enumerate((0, 2, 1, 3, 2, 1, 3, 1)):
                m.note("pluck", beat + i / 2, chord[pos] + 12, 0.25, 0.069, (-1) ** i * 0.59)
        if b < 8 or chorus or b >= 52:
            for offset, note, dur in hook[b % 4]:
                if (b % 8 == 7 or b == 51) and offset >= 1.75:
                    note += 5
                m.note("glass" if chorus else "pluck", beat + offset, note, dur, 0.226 if chorus else 0.26)
                if chorus:
                    m.note("pluck", beat + offset, note - 12, dur, 0.124, -0.12)
        elif b % 2:
            for i in (0, 1, 2):
                m.note("neon", beat + i * 0.75, chord[3 - i] + 12, 0.62 if i < 2 else 1.4, 0.17)
    return m.finish()


def render(samples, number, title, artist):
    # normalize the full arrangement once so musical dynamics survive mastering.
    output = RADIO / f"afterhours-{number}.mp3"
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "bus.f32le"
        samples.astype("<f4").tofile(path)
        command = [
            "ffmpeg",
            "-nostdin",
            "-hide_banner",
            "-nostats",
            "-f",
            "f32le",
            "-ac",
            "2",
            "-ar",
            str(SR),
            "-i",
            str(path),
        ]
        stats = subprocess.run(
            [*command, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
            check=True,
            capture_output=True,
            text=True,
        ).stderr
        measure = json.loads(stats[stats.rindex("{") : stats.rindex("}") + 1])
        gain = min(-14.55 - float(measure["input_i"]), -1.8 - float(measure["input_tp"]))
        print(title, "raw", measure["input_i"], "LUFS", measure["input_tp"], "dBTP", "gain", gain)
        subprocess.run(
            [
                *command,
                "-loglevel",
                "error",
                "-af",
                f"volume={gain:.2f}dB",
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "128k",
                "-metadata",
                "title=" + title,
                "-metadata",
                "artist=" + artist,
                "-metadata",
                "album=Afterhours 88.6",
                "-y",
                str(output),
            ],
            check=True,
        )


def ferry():
    m = Mix(108, 48, True)
    # c-sharp minor over a straight-eighth bass figure.
    changes = [
        (37, [52, 56, 59, 63]),
        (33, [52, 56, 59, 61]),
        (40, [51, 56, 59, 66]),
        (35, [51, 54, 56, 59]),
        (30, [52, 57, 61, 68]),
        (32, [51, 54, 60, 63]),
    ]
    melody = [
        [(0, 68, 1.28), (1.5, 71, 0.48), (2, 73, 1.6)],
        [(0.5, 71, 0.38), (1, 68, 0.89), (2, 64, 1.59)],
        [(0, 63, 0.39), (0.5, 64, 0.39), (1, 68, 1.4), (2.5, 66, 0.4), (3, 64, 0.78)],
        [(0, 66, 1.7), (2, 63, 0.45), (2.5, 59, 0.46), (3, 63, 0.6)],
        [(0, 68, 0.9), (1, 71, 0.44), (1.5, 73, 0.92), (2.5, 76, 1.35)],
        [(0, 75, 0.46), (0.5, 73, 0.88), (1.5, 71, 0.88), (2.5, 68, 1.25)],
        [(0, 66, 0.55), (0.75, 68, 0.5), (1.5, 71, 0.76), (2.5, 68, 0.4), (3, 66, 0.84)],
        [(0, 63, 1.35), (1.5, 66, 0.44), (2, 68, 0.78), (3, 72, 0.79)],
    ]
    for bar in range(48):
        beat = bar * 4
        step = bar % 8
        bridge = 24 <= bar < 32
        full = 16 <= bar < 24 or 32 <= bar < 46
        progression = [0, 1, 2, 3, 0, 1, 2, 5]
        if bridge or 8 <= bar < 16:
            progression = [4, 1, 0, 3, 4, 1, 3, 5]
        root, chord = changes[progression[step]]
        if bar == 47:
            m.hit("kick", beat, 0.93)
            m.hit("ride", beat, 0.19)
            for i, key in enumerate(changes[0][1]):
                m.note("strings", beat, key, 2.8, 0.1, i * 0.55 - 0.8)
            m.note("bass", beat, 37, 2, 0.41)
            m.note("neon", beat, 73, 1.85, 0.18)
            break
        if bar in (0, 8, 16, 24, 32, 40):
            if bar == 0:
                m.hit("ride", beat, 0.15)
            else:
                m.lift(beat, 4 if bar != 32 else 8)
        for i, key in enumerate(chord):
            m.note("strings", beat, key, 3.97, 0.108 if full else 0.088, (i - 1.5) / 2)
            for offset in [0, 2.5] if not full else [0, 0.75, 2.5]:
                m.note("keys", beat + offset + 0.014 * i, key, 0.65, 0.076, 0.52 - i * 0.36)
        if not (24 <= bar < 28):
            # leave a pocket for the snare and answer the bass on the offbeats.
            kicks = (0, 1.5, 2, 3.5) if bar % 2 else (0, 0.75, 2)
            for pos in kicks:
                if step != 7 or pos < 2.5:
                    m.hit("kick", beat + pos, 0.84)
            for pos in (1, 3):
                if step != 7 or pos == 1:
                    m.hit("snare", beat + pos + 0.011, 0.65)
            for i in range(8):
                pos = beat + i / 2
                if step == 7 and i >= 5:
                    break
                rising = (0, 0, 12, 0, 7, 12, 0, 12)
                falling = (0, 12, 0, 12, 0, 0, 7, 0)
                key = root + (rising if bar % 2 else falling)[i]
                m.note("bass", pos, key, 0.415, 0.37 if key == root else 0.239)
                m.hit("open" if i == 5 else "hat", pos + 0.008, 0.12 if i % 2 else 0.082, -0.25)
                if full:
                    m.hit("hat", pos + 0.27, 0.063, 0.44)
            if step == 7 or bar == 46:
                for j, pitch in enumerate((1.48, 1.29, 1.05, 0.9, 0.74)):
                    sample = m.kit["tom"]
                    index = np.arange(len(sample))
                    bent = np.interp(index * pitch, index, sample, right=0)
                    m.add(m.drums, beat + 2.5 + j * 0.29, bent, 0.45 + j * 0.025, 0.55 - j * 0.27)
        else:
            m.note("bass", beat, root, 3.68, 0.26)
        if full or bar < 8:
            for offset, key, length in melody[step]:
                m.note("neon", beat + offset, key, length, 0.215 if full else 0.184)
                if full:
                    m.note("keys", beat + offset, key + 12, length, 0.097, -0.33)
                    m.note("pluck", beat + offset + 0.02, key, length, 0.089, 0.35)
        else:
            for j, i in enumerate((0, 2, 3, 1, 2)):
                pos = beat + j * 0.75
                m.note("keys", pos, chord[i] + 12, 0.68, 0.173, (-1) ** j * 0.41)
                m.note("pluck", pos, chord[i] + 12, 0.55, 0.072)
            if bar % 2:
                m.note("neon", beat + 0.5, chord[0] + 12, 2.8, 0.132, 0.16)
        if 40 <= bar < 46 or 12 <= bar < 16:
            for j, i in enumerate((1, 3, 0, 2, 1, 2, 0, 1)):
                m.note("pluck", beat + j / 2, chord[i] + 12, 0.39, 0.067, 0.68 * (-1) ** i)
    return m.finish()


if __name__ == "__main__":
    RADIO.mkdir(parents=True, exist_ok=True)
    render(gardiner(), 1, "Gardiner Glow", "Lake Effect Club")
    render(ferry(), 2, "Last Ferry", "Spadina Blue")
