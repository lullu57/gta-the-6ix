# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1"]
# ///
"""Render both original Junction instrumentals with uv run scene/music/junction.py."""

import json
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
from numpy import exp, pi, sin
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100
OUT = Path(__file__).resolve().parents[2] / "deck" / "radio"
TAU = 2 * pi

# each measure has a bass note, a keyboard voicing and a melodic phrase.
# melody tuples give onset, midi note and length in sixteenths.
WESTBOUND = [
    (29, (53, 60, 63, 67, 68), [(0, 72, 3), (3, 75, 1), (5, 79, 2), (7, 77, 5), (14, 72, 1)]),
    (37, (53, 56, 60, 63, 65), [(0, 68, 3), (5, 72, 3), (10, 75, 2), (13, 72, 2)]),
    (32, (55, 60, 63, 67, 70), [(0, 72, 3), (3, 75, 1), (5, 79, 2), (7, 77, 2), (10, 75, 4)]),
    (27, (55, 58, 62, 65, 70), [(2, 70, 1), (4, 72, 3), (9, 70, 1), (10, 67, 5)]),
    (29, (53, 60, 63, 67, 68), [(0, 72, 3), (3, 75, 1), (5, 79, 2), (7, 77, 4), (12, 80, 3)]),
    (37, (53, 56, 60, 63, 65), [(0, 79, 2), (2, 77, 4), (8, 72, 3), (13, 68, 2)]),
    (34, (53, 56, 60, 61, 65), [(0, 70, 3), (3, 72, 2), (7, 77, 2), (10, 75, 3)]),
    (36, (52, 55, 58, 61, 67), [(1, 73, 1), (3, 72, 3), (9, 67, 3), (14, 64, 1)]),
]
WARM = [
    (38, (54, 57, 61, 64, 69), [(0, 78, 3), (5, 76, 1), (6, 73, 3), (11, 76, 3)]),
    (37, (52, 56, 59, 64, 68), [(1, 71, 4), (7, 73, 1), (9, 76, 2), (11, 80, 3)]),
    (35, (50, 54, 57, 61, 66), [(0, 78, 3), (5, 76, 1), (6, 73, 2), (9, 71, 2), (12, 69, 3)]),
    (30, (52, 57, 61, 68), [(0, 68, 1), (1, 69, 3), (7, 73, 4), (14, 76, 1)]),
    (38, (54, 57, 61, 64, 69), [(0, 78, 3), (5, 81, 1), (6, 80, 3), (11, 76, 2), (13, 73, 2)]),
    (37, (52, 56, 59, 64, 68), [(1, 71, 3), (7, 73, 1), (9, 76, 2), (11, 80, 4)]),
    (35, (50, 54, 57, 61, 66), [(0, 78, 2), (3, 76, 1), (5, 74, 3), (10, 69, 4)]),
    (28, (52, 56, 59, 61, 66), [(0, 71, 1), (1, 73, 3), (6, 68, 4), (11, 71, 2), (14, 73, 1)]),
]


def seconds(length):
    return np.arange(round(length * RATE)) / RATE


def eq(data, freq, kind):
    return sosfilt(butter(2, freq, kind, fs=RATE, output="sos"), data, axis=0)


def noise(rng, t, band):
    sound = eq(rng.normal(size=len(t)), band, "bandpass")
    return sound / sound.std()


@lru_cache(maxsize=128)
def note(voice, midi, length, bright):
    # synthesize reusable one-shots with distinct attack and release curves.
    freq = 440 * 2 ** ((midi - 69) / 12)
    t = seconds(length + 0.52)
    p = TAU * freq * t
    if voice == "keys":
        mod = (1.3 if bright else 0.7) * exp(-t * 9) * sin(p * 2.003)
        body = sin(p + mod) + 0.23 * sin(2.006 * p) + 0.12 * sin(0.996 * p)
        sound = body * exp(-t * 1.25) + 0.34 * exp(-t * 12) * sin(5.04 * p)
        attack, release = 0.004, 0.09
    elif voice == "pad":
        bloom = p + 0.12 * sin(TAU * 4.6 * t)
        sound = 0.47 * (sin(bloom * 0.996) + sin(p * 1.003)) + 0.22 * sin(p * 2)
        attack, release = 0.22, 0.12
    elif voice == "lead":
        vibrato = 0.12 * sin(TAU * 5.4 * t) * (1 - exp(-5 * t))
        bend = 0.003 * freq * exp(-38 * t)
        wave = p + bend + vibrato
        if bright:
            # muted string with a brief fret buzz and a doubled pick attack.
            sound = sin(wave + 0.8 * sin(2 * wave) * exp(-t * 17)) + 0.3 * sin(1.996 * wave)
            sound += 0.25 * sin(3.002 * wave) * exp(-t * 7) + 0.19 * sin(5 * p) * exp(-t * 38)
            sound *= exp(-t * 3.6)
        else:
            sound = sin(wave + 1.1 * sin(1.5 * p) * exp(-t * 12)) + 0.24 * sin(wave * 1.005)
            sound += 0.43 * sin(p * 2.005) * exp(-t * 6) + 0.15 * sin(3 * p) * exp(-t * 8)
            sound *= exp(-t * 2.5)
        attack, release = 0.006, 0.105
    else:
        # a breathy portamento answer to the plucked phrases.
        wave = p + freq * 0.006 * exp(-t * 22) + 0.19 * sin(33 * t)
        sound = (sin(wave) + 0.31 * sin(wave * 2.002) + 0.18 * sin(wave * 3)) * exp(-t * 0.86)
        attack, release = 0.042, 0.073
    return sound * (1 - exp(-t / attack)) * exp(-np.maximum(0, t - length) / release)


def sub(midi, length, glide, bright):
    t = seconds(length + 0.028)
    hz = 440 * 2 ** ((midi - 69) / 12)
    # glide down from a fifth or up to an octave on selected turnarounds.
    pitch = hz * 2 ** (np.interp(t, [0, length * 0.55, length * 0.87], [0, 0, glide]) / 12)
    p = TAU * (np.cumsum(pitch) / RATE - 0.41 * exp(-t * 80))
    wave = sin(p) + (0.28 if bright else 0.19) * sin(2 * p) + 0.08 * sin(3 * p)
    if bright:
        wave += sin(4 * p) * exp(-t * 17) * 0.44
    drive = 1.25 if bright else 1.62
    sound = np.tanh(wave * drive) * (1 - exp(-t * 130)) * exp(-t * (2 if bright else 0.6))
    return sound * np.clip((length + 0.028 - t) / 0.028, 0, 1)


def drums(rng, bright):
    t = seconds(0.68)
    pitch = 56 if bright else 49
    kick = sin(TAU * (pitch * t - 3.2 * exp(-50 * t) - 0.3 * exp(-440 * t)))
    kick += 0.16 * noise(rng, t, [1200, 5800]) * exp(-350 * t)
    kick = np.tanh(1.95 * kick * exp(-t * (13 if bright else 10)))
    shell = sin(TAU * (204 * t - 0.6 * exp(-80 * t))) + 0.37 * sin(TAU * 348 * t)
    clap = np.interp(t, [0, 0.007, 0.008, 0.014, 0.016, 0.029, 0.033], [1, 0.1, 1, 0, 1, 0.12, 1])
    snare = 0.8 * shell * exp(-t * 27) + 0.59 * noise(rng, t, [960, 8500]) * clap * exp(-t * 16)
    rim = sum(sin(TAU * f * t) for f in [468, 1096, 1828]) * exp(-t * 78)
    rim += 0.21 * noise(rng, t, [3000, 7000]) * exp(-t * 47)
    metal = sum(np.sign(sin(TAU * f * t)) for f in [357, 612, 848, 1031, 1229])
    hat = 0.69 * noise(rng, t, [6500, 14500]) + 0.43 * eq(metal, 7900, "highpass")
    shake = noise(rng, t, [4500, 11000]) * (1 - exp(-t * 124)) * exp(-t * 42)
    sounds = [kick, snare, rim, hat * exp(-t * 49), hat * exp(-t * 9.5), shake]
    return [x * np.minimum(t / 0.0007, 1) for x in sounds]


def compose(bright):
    rng = np.random.default_rng(946 + int(bright))
    score = WARM if bright else WESTBOUND
    step = 15 / (96 if bright else 88)
    total = 40 * 16 * step
    size = round(RATE * total)
    band, kit, low = [np.zeros((size, 2), dtype=np.float32) for _ in range(3)]
    duck = np.ones(size)
    kick, snare, rim, tick, open_hat, shaker = drums(rng, bright)

    def play(bus, when, signal, level, pan=0):
        i = max(0, round(when * RATE))
        n = min(len(signal), size - i)
        if n > 0:
            bus[i : i + n] += signal[:n, None] * level * np.sqrt([1 - pan, 1 + pan])

    swing = 0.155 if bright else 0.055
    for bar in range(40):
        root, chord, hook = score[bar % 8]
        beat = bar * 16 * step

        def at(s, beat=beat):
            return beat + (s + swing * (int(s) % 2)) * step

        chorus = bar < 8 or 16 <= bar < 24 or bar >= 32
        breakdown = 24 <= bar < 28 or bar == 39
        fill = bar % 4 == 3
        # stagger the chord attacks and put the upper voices on a wider stage.
        if bright:
            stabs = [(0, 5, 1), (6, 2, 0.68), (10, 3.4, 0.9), (15, 0.7, 0.54)]
        else:
            stabs = [(0, 9, 1), (11, 3, 0.67)]
        if breakdown:
            stabs = [(0, 13, 1)]
        for offset, hold, level in stabs:
            for j, key in enumerate(chord):
                play(
                    band,
                    at(offset) + j * 0.009,
                    note("keys", key, step * hold, bright),
                    0.092 * level * rng.uniform(0.84, 1.08),
                    (-1) ** j * 0.39,
                )
        if chorus or breakdown:
            for j, key in enumerate(chord[1:]):
                play(band, beat, note("pad", key, 15 * step, bright), 0.061, (-1) ** j * 0.68)

        # let the answering line take over during the verses.
        for offset, key, hold in hook:
            if not chorus and offset < 7:
                continue
            play(band, at(offset), note("lead", key, hold * step, bright), 0.17, -0.13)
            if bar >= 32 and offset < 8:
                play(band, at(offset) + 0.018, note("lead", key - 12, hold * step, bright), 0.093, 0.33)
        if not chorus or (bar >= 16 and bar % 2):
            for offset, key, hold in [(1, chord[-1], 3), (5, chord[-2], 2), (7, chord[2], 4)]:
                play(band, at(offset), note("answer", key, hold * step, bright), 0.104, 0.27)

        if breakdown:
            bass = [(0, 10)]
        elif bright:
            bass = [(0, 3), (3.5, 1.5), (6, 3.5), (10, 2), (13, 2.3)]
        elif bar % 2:
            bass = [(0, 5.5), (7, 2), (10, 2), (12.5, 2.75)]
        else:
            bass = [(0, 5), (6, 3), (11, 3.5)]
        for i, (s, length) in enumerate(bass):
            key = root
            if bright and i in (1, 4):
                key = root + (7 if i == 1 else 12)
            elif not bright and i == 1 and bar % 4 == 2:
                key += 12
            slide = 0
            if not bright and fill and i == len(bass) - 1:
                slide = 12 if bar % 8 == 3 else -7
            play(low, at(s), sub(key, length * step, slide, bright), 0.403 if bright else 0.385)

        if not breakdown:
            hits = [0, 6, 10, 13] if bright else [s for s, _ in bass]
            if bar % 4 == 1:
                hits = [0, 5, 7, 10, 14] if bright else [0, 3, 7, 10, 12.5]
            for s in hits:
                play(kit, at(s), kick, 0.68 if s == 0 else 0.57)
                start = round(at(s) * RATE)
                t = seconds(0.24)
                n = min(size - start, len(t))
                duck[start : start + n] = 1 - 0.76 * exp(-t[:n] * 12)
        for s in [4, 12]:
            if not breakdown:
                play(kit, at(s) + (0.017 if bright else 0.009), snare, 0.41)
                play(kit, at(s) + 0.006, rim, 0.102, 0.15)
            elif bar != 39:
                play(kit, at(s), rim, 0.137, -0.13)
        if bar == 39:
            continue
        if bright or not breakdown:
            for s in range(0, 16, 2):
                opened = s == 14 and bar % 2 or s == 6 and bar % 4 == 2
                velocity = 0.106 if opened else (0.106 if s % 4 == 0 else 0.075)
                if breakdown:
                    velocity *= 0.4
                play(
                    kit,
                    at(s) + rng.uniform(-0.003, 0.004),
                    open_hat if opened else tick,
                    velocity * rng.uniform(0.78, 1.08),
                    -0.27,
                )
            if bright:
                for s in range(1, 16, 2):
                    play(kit, at(s) - 0.006, shaker, 0.049 if s % 4 == 1 else 0.09, 0.48)
            else:
                for s in [3, 7, 9, 13] if bar % 2 else [1, 7, 15]:
                    play(kit, at(s), tick, 0.063, 0.33)
            if fill:
                for i in range(6):
                    play(kit, at(14 + i / 3), tick, 0.045 + i * 0.013, -0.48 + i * 0.19)
                play(kit, at(15), snare, 0.17)
            else:
                play(kit, at(9 if bar % 2 else 11), rim, 0.084, 0.56)
        if bar in (7, 15, 23, 27, 31):
            t = seconds(step * 8)
            swell = noise(rng, t, [1100, 6200]) * (t / t[-1]) ** 3
            swell[-96:] *= np.linspace(1, 0, 96)
            play(kit, at(8), swell, 0.057)
            play(kit, at(16), swell[::-1], 0.07)

    # cross-feed dotted echoes. a short diffuse room ties the synths and kit together.
    for lag, level in [(3, 0.19), (6, 0.11)]:
        offset = round(step * lag * RATE)
        band[offset:] += eq(band[:-offset, ::-1], 2950, "lowpass") * level
    for channel in (0, 1):
        t = seconds(1.5)
        decay = noise(rng, t, [375, 4600]) * exp(-t * 5.2) * np.minimum(1, t * 55)
        decay /= np.linalg.norm(decay)
        wet = 0.21 * band[:, channel] + 0.09 * kit[:, channel]
        band[:, channel] += fftconvolve(wet, decay)[:size]
    # give phone speakers a clear melody and keep the low end centered.
    band += eq(band, [660, 3500], "bandpass") * (0.34 if bright else 0.47)
    band += 0.23 * (band - band[:, ::-1])
    mix = kit + band * (0.78 + 0.22 * duck[:, None]) + low * duck[:, None]
    mix = np.tanh(eq(mix, 26, "highpass") * 1.2)
    fade = round(RATE * 2.3)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.4
    return mix.astype("<f4").tobytes()


def encode(index, title, artist):
    pcm = compose(index == 2)
    command = [
        "ffmpeg",
        "-nostdin",
        "-y",
        "-hide_banner",
        "-f",
        "f32le",
        "-ar",
        str(RATE),
        "-ac",
        "2",
        "-i",
        "pipe:0",
        "-af",
    ]
    meter = "loudnorm=I=-15:TP=-2:LRA=10"
    stats = subprocess.run(
        command + [meter + ":print_format=json", "-f", "null", "-"],
        input=pcm,
        capture_output=True,
        check=True,
    ).stderr.decode()
    levels = json.loads(stats[stats.rindex("{") : stats.rindex("}") + 1])
    gain = min(-15 - float(levels["input_i"]), -2 - float(levels["input_tp"]))
    subprocess.run(
        command
        + [
            f"volume={gain}dB",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            "-metadata",
            "artist=" + artist,
            "-metadata",
            "title=" + title,
            "-metadata",
            "album=Junction 94.9",
            "-loglevel",
            "error",
            str(OUT / f"junction-{index}.mp3"),
        ],
        input=pcm,
        check=True,
    )


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    encode(1, "Westbound Glass", "Palisade North")
    encode(2, "Warm Signal", "Velour Index")
