# /// script
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
"""Render Islands 103.5 from the score. Run with uv run scene/music/islands.py."""

import re
import subprocess
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 44_100
TAU = 2 * np.pi
OUTPUT = Path(__file__).resolve().parents[2] / "deck/radio"


def clock(seconds):
    return np.arange(round(RATE * seconds)) / RATE


def band(wave, low, high):
    return signal.sosfilt(
        signal.butter(2, (low, high), "band", fs=RATE, output="sos"), wave
    )


def pitched(t, hz, drop, duration):
    return TAU * (hz * t + drop * duration * (1 - np.exp(-t / duration)))


@lru_cache(maxsize=256)
def note(voice, midi, length, bend):
    """A small electric combo. Length and the release tail are independent."""
    release = {
        "bass": 0.035,
        "keys": 0.14,
        "guitar": 0.07,
        "vibes": 0.32,
        "chop": 0.03,
    }[voice]
    t = clock(length + release * 5)
    rng = np.random.default_rng(421 + midi)
    noise = rng.normal(size=len(t))
    hz = 440 * 2 ** ((midi - 69) / 12)
    phase = TAU * hz * t
    damp = np.exp(-np.maximum(t - length, 0) / release)
    attack = 0.003

    if voice == "keys":
        # the steel tine rings sharply at first and softens into a round note.
        tine = np.sin(phase * 1.002 + 0.67 * np.sin(phase * 3.006) * np.exp(-5 * t))
        body = np.sin(phase + 0.32 * np.sin(phase) * np.exp(-2.6 * t))
        ping = np.sin(phase * 6.86) * np.exp(-17 * t)
        wave = (0.78 * body + 0.35 * tine + 0.1 * ping) * np.exp(-1.1 * t)
        wave *= 1 + 0.07 * np.sin(31 * t)
        attack = 0.005
    elif voice == "vibes":
        # mallet, bar and a slowly turning resonator.
        wave = np.sin(phase) * np.exp(-1.18 * t)
        wave += 0.28 * np.sin(phase * 3.995) * np.exp(-6 * t)
        wave += 0.11 * np.sin(phase * 9.67) * np.exp(-27 * t)
        wave += 0.13 * band(noise, 950, 5100) * np.exp(-64 * t)
        wave *= 1 + 0.13 * np.sin(28 * t)
        attack = 0.0015
    else:
        # plucked strings with a moving pick position and slight inharmonicity.
        bass = voice == "bass"
        pick = 0.23 if bass else 0.14 if voice == "chop" else 0.18
        phase = pitched(t, hz, hz * 0.019, 0.029)
        if bend:
            phase -= TAU * hz * 0.098 * 0.03 * (1 - np.exp(-t / 0.03))
        if voice == "guitar":
            phase += 0.002 * hz * np.sin(32.4 * t) * np.clip((t - 0.13) * 4, 0, 1)
        wave = np.zeros_like(t)
        for k in range(1, 13 if bass else 9):
            level = np.sin(pick * k * np.pi) / (k**1.24 * np.sin(pick * np.pi))
            decay = (1.25 if bass else 1.85) + k**1.7 * 0.26
            wave += (
                level * np.sin(phase * k * (1 + k * k * 0.000025)) * np.exp(-decay * t)
            )
        wave += 0.21 * band(noise, 470, 4300) * np.exp(-94 * t)
        wave = np.tanh(1.55 * wave)
        if voice == "chop":
            wave = band(wave, 495, 4700) * np.exp(-5 * t)
            attack = 0.001

    return (wave * (1 - np.exp(-t / attack)) * damp).astype(np.float32)


@lru_cache
def drum(kind, variant):
    t = clock(1.6 if kind == "crash" else 0.54)
    noise = np.random.default_rng(416 + variant).normal(size=len(t))
    if kind == "kick":
        wave = np.sin(pitched(t, 52, 105, 0.022)) * np.exp(-11.5 * t)
        wave += 0.29 * band(noise, 530, 3500) * np.exp(-275 * t)
    elif kind == "snare":
        wave = 0.65 * np.sin(pitched(t, 183 + variant, 80, 0.015)) * np.exp(-24 * t)
        wave += 0.3 * np.sin(TAU * 348 * t) * np.exp(-30 * t)
        wave += band(noise, 920, 11200) * (
            0.72 * np.exp(-22 * t) + 0.24 * np.exp(-11 * t)
        )
        wave += 0.32 * band(noise, 510, 3200) * np.exp(-(((t - 0.014) / 0.004) ** 2))
    elif kind in ("rim", "conga"):
        f = (486 if kind == "rim" else 247) + variant * 9
        wave = np.sin(pitched(t, f, 47, 0.013)) + 0.45 * np.sin(TAU * f * 1.59 * t)
        wave = (wave + 0.51 * noise) * np.exp(-t * (97 if kind == "rim" else 18))
    else:
        fall = {"hat": 51, "open": 12, "crash": 2.7, "shake": 35}[kind]
        metal = sum(np.sin(TAU * f * t) for f in [4905, 6237, 8164, 9580, 11062])
        wave = band(noise, 5750, 16500) + 0.045 * metal
        if kind in ("open", "crash"):
            wave += 0.42 * band(noise, 2900, 7200)
        if kind == "shake":
            wave *= np.minimum(1, t * 45)
        wave *= np.exp(-t * fall)
    return (wave * np.minimum(1, 1800 * t)).astype(np.float32)


class Song:
    def __init__(self, bpm, bars):
        self.beat = 60 / bpm
        self.bars = bars
        self.rng = np.random.default_rng(bpm)
        self.audio = np.zeros(
            (round((bars * self.beat * 4 + 0.86) * RATE), 2), np.float32
        )
        self.send = np.zeros(len(self.audio), np.float32)
        self.bar = 0

    def mix(self, sound, beat, gain, pan, room=0.0, lag=0):
        time = (self.bar * 4 + beat) * self.beat + lag + self.rng.normal(0, 0.003)
        i = max(0, round(time * RATE))
        clip = sound[: max(0, len(self.audio) - i)] * (
            gain * self.rng.uniform(0.95, 1.05)
        )
        out = self.audio[i : i + len(clip)]
        out[:, 0] += clip * np.sqrt(1 - pan)
        out[:, 1] += clip * np.sqrt(1 + pan)
        self.send[i : i + len(clip)] += clip * room

    def kit(self, name, beat, gain, pan=0):
        wet = 0.04 if name == "kick" else 0.4
        self.mix(drum(name, self.rng.integers(8)), beat, gain, pan, wet)

    def play(self, voice, pitch, beat, duration, gain, pan=0, bend=False, lag=0):
        sound = note(voice, pitch, round(self.beat * duration, 3), bend)
        wet = {"bass": 0, "keys": 0.4, "guitar": 0.68, "vibes": 0.68, "chop": 0.32}[
            voice
        ]
        self.mix(sound, beat, gain, pan, wet, lag)

    def chord(self, notes, beat, length, gain, chop=False):
        for i, pitch in enumerate(notes):
            self.play(
                "chop" if chop else "keys",
                pitch,
                beat,
                length,
                gain,
                0.54 if chop else -0.42 + 0.115 * i,
                lag=i * (0.006 if chop else 0.011),
            )

    def melody(self, voice, phrase, gain, pan):
        for beat, pitch, length in phrase:
            self.play(voice, abs(pitch), beat, length, gain, pan, bend=pitch < 0)
            # a quiet dotted eighth answer on the far side of the band.
            self.play(
                voice,
                abs(pitch),
                beat + 0.75,
                length,
                gain * 0.12,
                -pan * 2,
                bend=pitch < 0,
            )

    def finish(self, path, title, artist):
        # short stereo room with early reflections and a diffuse high frequency tail.
        for ch in range(2):
            t = clock(1.2)
            impulse = self.rng.normal(size=len(t)) * np.exp(-t * 6) * (t > 0.024)
            impulse = band(impulse, 340, 6100)
            impulse *= 0.31 / np.linalg.norm(impulse)
            impulse[round((0.013 + ch * 0.008) * RATE)] = 0.2
            self.audio[:, ch] += signal.oaconvolve(self.send, impulse, mode="full")[
                : len(self.audio)
            ]
        self.audio *= 1.48
        mix = np.tanh(self.audio)
        mix[-RATE:] *= np.linspace(1, 0, RATE)[:, None]
        with TemporaryDirectory(prefix="islands-") as tmp:
            src = Path(tmp) / "band.wav"
            wavfile.write(src, RATE, mix)
            ffmpeg = ["ffmpeg", "-hide_banner", "-nostdin", "-i", str(src)]
            stats = subprocess.run(
                ffmpeg + ["-af", "ebur128=peak=true", "-f", "null", "-"],
                capture_output=True,
                text=True,
                check=True,
            ).stderr
            loudness = float(re.findall(r"I:\s*(-?[\d.]+) LUFS", stats)[-1])
            gain = -15 - loudness
            subprocess.run(
                ffmpeg
                + [
                    "-loglevel",
                    "error",
                    "-af",
                    f"volume={gain}dB,alimiter=limit=0.79:level=0:latency=1",
                    "-metadata",
                    f"title={title}",
                    "-metadata",
                    f"artist={artist}",
                    "-metadata",
                    "album=Islands 103.5",
                    "-ar",
                    str(RATE),
                    "-c:a",
                    "libmp3lame",
                    "-b:a",
                    "128k",
                    "-y",
                    str(OUTPUT / path),
                ],
                check=True,
            )


# roots and rootless voicings. bass notes are independent of keyboard inversions.
DM = (38, [53, 60, 64, 69])
G13 = (31, [53, 59, 64, 69])
C9 = (36, [52, 59, 62, 67])
A7 = (33, [55, 61, 65, 69])
F9 = (41, [57, 60, 64, 67])
EM = (40, [55, 59, 62, 66])
AM = (33, [55, 60, 64, 71])

# the score is grouped by bar, each tuple giving a beat, midi pitch and duration in beats.
# negative note numbers mark slides up to the target pitch.
# fmt: off
HANLAN_HOOK = [
    [(0, 69, 0.45), (0.53, 72, 0.18), (0.75, -74, 0.63), (1.53, 76, 0.36),
     (2.27, 74, 0.25), (2.53, 72, 0.28), (3, 69, 0.55)],
    [(0.53, 67, 0.31), (1, 71, 0.27), (1.53, 74, 0.51), (2.27, -76, 1.08), (3.75, 74, 0.18)],
    [(0, 71, 0.68), (0.77, 67, 0.26), (1.53, 64, 0.25), (1.8, 62, 0.2), (2, 64, 0.91)],
    [(0.53, 64, 0.25), (1, 67, 0.36), (1.53, 69, 0.57), (2.53, 73, 0.37), (3, 72, 0.17), (3.28, 69, 0.49)],
    [(0, 69, 0.32), (0.53, 72, 0.17), (0.75, -74, 0.61), (1.53, 76, 0.44),
     (2.27, -81, 0.61), (3, 79, 0.3), (3.53, 76, 0.44)],
    [(0.28, 77, 0.27), (0.78, 76, 0.19), (1, 74, 0.56), (1.78, 71, 0.33), (2.53, 67, 0.96)],
    [(0, -72, 1.02), (1.5, 71, 0.34), (2, 67, 0.25), (2.54, 64, 0.48), (3.4, 62, 0.24)],
    [(0, 61, 0.45), (1.02, 64, 0.37), (1.53, -69, 0.36), (2.02, 67, 0.2), (2.32, 65, 0.19), (2.54, 64, 0.47)],
]

HANLAN_BRIDGE = [
    [(0.26, 72, 0.49), (1, 76, 0.39), (1.51, 79, 1.16), (3.04, 81, 0.42)],
    [(0, 83, 0.51), (0.76, 81, 0.34), (1.52, -79, 0.37), (2.04, 76, 0.91)],
    [(0, 71, 0.39), (0.52, 74, 0.34), (1.03, 76, 0.87), (2.51, 79, 0.35), (3.02, 78, 0.82)],
    [(0, 76, 0.87), (1.8, 72, 0.23), (2.03, 71, 0.25), (2.51, 69, 0.82)],
    [(0.52, 65, 0.36), (1.02, 69, 0.57), (1.8, 72, 0.5), (2.51, -74, 0.94)],
    [(0, 71, 0.24), (0.28, 69, 0.28), (0.75, 67, 0.41), (1.53, 64, 0.18), (1.82, 67, 1.3)],
    [(0.54, 71, 0.27), (1, 74, 0.5), (1.79, 76, 0.31), (2.5, 79, 0.72), (3.5, 76, 0.34)],
    [(0, 73, 0.77), (1, 69, 0.49), (2, 64, 0.26), (2.49, 67, 0.19), (2.77, 69, 0.61)],
]
# fmt: on


def hanlans_point():
    song = Song(111, 48)
    main = [DM, G13, C9, A7] * 2
    bridge = [F9, G13, EM, AM, DM, G13, EM, A7]
    for bar in range(song.bars):
        song.bar = bar
        section, i = divmod(bar, 8)
        middle = section in (1, 4)
        harmony = bridge if middle else main
        root, chord = harmony[i]
        next_root = harmony[(i + 1) % 8][0]
        if bar == 47:
            song.kit("kick", 0, 0.59)
            song.kit("crash", 0, 0.093, -0.37)
            song.chord(DM[1], 0, 3.05, 0.095)
            song.play("bass", 38, 0, 2.25, 0.28)
            song.play("guitar", 74, 0, 2.71, 0.21, 0.24, True)
            break
        sparse = section == 3 and i < 4
        if i == 0 and section != 3:
            song.kit("crash", 0, 0.097, -0.44)
        if not sparse:
            kicks = [0, 1.53, 2, 2.78] if i % 2 == 0 else [0, 0.78, 1.53, 2.55, 3.53]
            for beat in kicks:
                song.kit("kick", beat, 0.54 if beat % 1 == 0 else 0.43)
            for beat in (1.02, 3.02):
                song.kit("snare", beat, 0.33)
                song.kit("rim", beat + 0.013, 0.096, 0.29)
            song.kit("snare", 2.28 if i % 2 else 0.76, 0.065, 0.07)
            if i in (3, 7):
                for beat, gain in [(3.27, 0.08), (3.54, 0.21), (3.8, 0.14)]:
                    song.kit("snare", beat, gain, 0.16)
        for n in range(8):
            beat = n / 2 + (n % 2) * 0.018
            kind = "open" if n == 7 and i % 2 else "hat"
            song.kit(kind, beat, 0.047 if n % 2 == 0 else 0.086, -0.32)
            if section in (2, 4, 5):
                song.kit("shake", beat + 0.27, 0.052, 0.47)
        if middle or sparse:
            for beat in [0.78, 2.04, 2.51, 3.77]:
                song.kit("conga", beat, 0.079, 0.53)
        bass = [
            (0, root, 0.66),
            (0.79, root + 12, 0.13),
            (1.53, root + 7, 0.33),
            (2, root, 0.45),
            (2.78, root + 12, 0.23),
            (3.53, next_root - 1, 0.35),
        ]
        if i % 2:
            bass = [
                (0, root, 0.51),
                (0.77, root, 0.33),
                (1.53, root + 12, 0.28),
                (2.53, root + 7, 0.54),
                (3.3, next_root + 2, 0.17),
                (3.54, next_root + 1, 0.38),
            ]
        if sparse:
            bass = [(0, root, 1.22), (2.51, root + 7, 0.48)]
        for beat, pitch, length in bass:
            song.play("bass", pitch, beat, length, 0.29 if pitch < root + 12 else 0.21)
        if middle or sparse:
            song.chord(chord, 0, 1.98, 0.086)
            song.chord(chord, 2.52, 0.71, 0.073)
        else:
            for beat, length in [(0, 0.46), (1.53, 0.58), (2.78, 0.2), (3.51, 0.28)]:
                song.chord(chord, beat, length, 0.075)
        if not sparse:
            for beat in [0.54, 1.78, 2.54, 3.24] if i % 2 else [0.78, 1.28, 2.54, 3.26]:
                song.chord(chord[1:], beat, 0.105, 0.104, chop=True)
        line = (HANLAN_BRIDGE if middle else HANLAN_HOOK)[i]
        if (middle and section == 1) or sparse:
            song.melody("vibes", line, 0.204, 0.23)
        elif section == 3:
            song.melody("keys", line, 0.17, 0.11)
        else:
            song.melody("guitar", line, 0.193, 0.16)
            if section == 5 or (section == 2 and i >= 4):
                song.melody(
                    "vibes",
                    [(b, abs(n), d) for b, n, d in line if d > 0.4],
                    0.093,
                    -0.34,
                )
    song.finish("islands-1.mp3", "Hanlan’s Point", "June Canoe")


FM = (41, [56, 60, 63, 67])
BBM = (34, [56, 60, 61, 65])
EB = (39, [55, 61, 65, 72])
AB = (32, [55, 60, 63, 70])
DB = (37, [53, 60, 63, 68])
G_HALF = (31, [53, 58, 61, 65])
C7 = (36, [52, 58, 61, 67])
CM = (36, [55, 58, 63, 67])

# fmt: off
LANTERN_HOOK = [
    [(0, 72, 0.64), (0.59, 75, 0.54), (1.58, 77, 1.32), (3.33, 75, 0.42)],
    [(0, 72, 1.26), (1.58, 68, 0.56), (2.33, 70, 0.25), (2.61, 72, 0.33), (3.02, 73, 0.65)],
    [(0.02, 70, 1.18), (1.61, 67, 0.45), (2.6, 65, 0.45), (3.10, 61, 0.75)],
    [(0, 63, 1.68), (2.63, 67, 0.27), (3.02, 68, 0.27), (3.59, 70, 0.25)],
    [(0, 72, 0.56), (0.59, 75, 0.47), (1.58, 77, 1.34), (3.36, 80, 0.52)],
    [(0.05, 77, 0.83), (1.04, 73, 1.07), (2.37, 70, 0.42), (3.05, 67, 0.65)],
    [(0.03, 64, 1.12), (1.27, 67, 0.32), (1.61, 70, 0.92), (2.61, 73, 0.32), (3.08, 72, 0.51)],
    [(0, 68, 1.4), (1.59, 67, 0.46), (2.07, 65, 1.23)],
]

LANTERN_ANSWER = [
    [(0.59, 63, 0.36), (1.03, -65, 1.44), (2.62, 68, 0.48), (3.13, 72, 0.73)],
    [(0, 74, 0.73), (1.33, 75, 0.21), (1.6, 74, 0.35), (2, -70, 1.41)],
    [(0.33, 72, 0.62), (1.06, 68, 0.34), (1.6, 65, 0.47), (2.61, 63, 1.06)],
    [(0, 61, 0.91), (1.59, 60, 0.37), (2.04, 61, 0.57), (2.81, -65, 1.02)],
    [(0, 67, 0.47), (0.63, 70, 0.42), (1.61, 73, 0.51), (2.62, 75, 0.42), (3.01, 77, 0.89)],
    [(0, -79, 0.85), (1.04, 77, 0.34), (1.58, 75, 0.51), (2.63, 72, 1.12)],
    [(0.62, 68, 0.42), (1.09, 72, 0.37), (1.6, -75, 0.38), (2.12, 77, 1.05)],
    [(0.01, 76, 0.72), (1.09, 73, 0.43), (1.62, 72, 0.5), (2.57, 70, 0.28), (3, 67, 0.63)],
]
# fmt: on


def lanterns():
    song = Song(89, 40)
    home = [FM, BBM, EB, AB, DB, G_HALF, C7, FM]
    reply = [DB, CM, FM, BBM, EB, AB, DB, C7]
    for bar in range(song.bars):
        song.bar = bar
        section, i = divmod(bar, 8)
        harmony = reply if section in (1, 3) else home
        root, chord = harmony[i]
        next_root = harmony[(i + 1) % 8][0]
        bridge = section == 3 and i < 4
        end = bar == song.bars - 1
        if end:
            song.kit("kick", 0, 0.48)
            song.kit("crash", 0.03, 0.056, 0.31)
            song.chord(chord, 0, 3.5, 0.091)
            song.play("bass", root, 0, 3, 0.33)
            song.melody(
                "vibes", [(0, 68, 0.51), (0.6, 72, 0.39), (1, 77, 2.46)], 0.23, 0.24
            )
            break

        if not bridge:
            for beat in [0, 1.6, 2.32] if i % 2 == 0 else [0, 0.59, 2.03, 3.57]:
                song.kit("kick", beat, 0.5 if beat == 0 else 0.36)
            for beat in [1.045, 3.043]:
                song.kit("rim", beat, 0.18, -0.17)
                song.kit("snare", beat + 0.006, 0.088 if section < 2 else 0.17, 0.13)
            for n in range(4):
                song.kit("hat", n, 0.042, 0.37)
                song.kit("shake", n + 0.59, 0.096, -0.48)
            if i % 4 == 3:
                song.kit("open", 3.57, 0.075, 0.38)
                song.kit("snare", 3.36, 0.09)
                song.kit("snare", 3.8, 0.056)
        if section in (1, 3, 4):
            for beat in [0.62, 2.32, 2.58, 3.72]:
                song.kit("conga", beat, 0.067, -0.41)
        if i == 0 and section in (2, 4):
            song.kit("crash", 0, 0.065, 0.23)

        song.chord(chord, 0.024, 1.58 if i % 2 else 1.08, 0.084)
        song.chord(chord, 2.59 if i % 2 else 1.59, 1.16, 0.064)
        if not bridge and i % 2 == 0:
            song.chord(chord[1:], 3.35, 0.28, 0.041)
        if section in (2, 4):
            for beat in [0.61, 1.62, 3.6]:
                song.chord(chord[1:], beat, 0.14, 0.076, chop=True)

        fifth = 6 if root == 31 else 7
        bass = [
            (0.02, root, 1.2),
            (1.61, root + fifth, 0.43),
            (2.32, root + 12, 0.57),
            (3.58, next_root - 1, 0.29),
        ]
        if i % 2:
            bass = [
                (0, root, 0.49),
                (0.61, root, 0.95),
                (2.04, root + fifth, 0.89),
                (3.34, next_root + 2, 0.26),
                (3.71, next_root + 1, 0.24),
            ]
        if bridge:
            bass = [(0, root, 1.86), (2.61, root + fifth, 0.72)]
        for beat, pitch, length in bass:
            song.play("bass", pitch, beat, length, 0.263)

        if section in (1, 3):
            song.melody("guitar", LANTERN_ANSWER[i], 0.163, 0.23)
            if i % 2:
                song.play("vibes", chord[-1] + 12, 3.51, 0.39, 0.09, -0.27)
        else:
            song.melody("vibes", LANTERN_HOOK[i], 0.22, 0.17)
            if section == 2 and i % 2:
                song.play("guitar", chord[-2], 0.58, 0.46, 0.102, -0.31, True)
                song.play("guitar", chord[-1], 1.03, 0.45, 0.105, -0.31)
            if section == 4:
                song.melody(
                    "guitar",
                    [
                        (beat, pitch - 12, length)
                        for beat, pitch, length in LANTERN_HOOK[i]
                        if length > 0.54
                    ],
                    0.127,
                    -0.19,
                )
    song.finish("islands-2.mp3", "Lanterns on the Lake", "The Wards")


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    hanlans_point()
    lanterns()
