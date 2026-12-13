import { place } from "./location.js";

// nyc dot 2024 samples by local clock hour. see ../activity for the queries.
// normalizing the mean per interval avoids weighting hours by sensor uptime.
function measured(peak, totals, samples) {
  const volumes = totals.map((value, hour) => value / samples[hour]);
  const max = Math.max(...volumes);
  return volumes.map((value) => 0.2 + (peak - 0.2) * (value / max));
}

const profiles = {
  "New York": {
    traffic: measured(
      1.28,
      [215250, 145212, 105818, 92737, 120682, 202764, 330806, 450057, 469181, 457066, 454488, 468454,
       486091, 509908, 539262, 556545, 558316, 556015, 527796, 479128, 431095, 379319, 334387, 284758],
      [3966, 3967, 3963, 3964, 3966, 3967, 3966, 3972, 3967, 3964, 3966, 3968,
       3968, 3968, 3968, 3968, 3967, 3967, 3966, 3967, 3968, 3967, 3967, 3966],
    ),
    walking: measured(
      1,
      [37122, 21912, 18442, 15308, 18842, 27274, 53714, 96006, 128462, 123372, 130018, 136256,
       136384, 149018, 158438, 166858, 170830, 168580, 153716, 127526, 99720, 77830, 61536, 51622],
      [21904, 21904, 21856, 21904, 21904, 21904, 21904, 21904, 21904, 21904, 21904, 21904,
       21904, 21908, 21920, 21920, 21920, 21920, 21920, 21920, 21920, 21920, 21920, 21920],
    ),
  },
  // authored gameplay curves, not observations. two commuting peaks, a later
  // evening in dubai and fewer outdoor walkers during its midday heat.
  Beirut: {
    traffic: [0.55, 0.4, 0.29, 0.24, 0.25, 0.37, 0.68, 1.12, 1.25, 1.11, 0.97, 0.92,
              0.99, 1.04, 1.1, 1.15, 1.23, 1.28, 1.16, 1, 0.94, 0.9, 0.79, 0.67],
    walking: [0.42, 0.31, 0.24, 0.2, 0.21, 0.29, 0.46, 0.68, 0.84, 0.89, 0.9, 0.94,
              0.98, 0.96, 0.87, 0.82, 0.85, 0.93, 1, 0.98, 0.91, 0.8, 0.68, 0.53],
  },
  Dubai: {
    traffic: [0.72, 0.53, 0.38, 0.31, 0.29, 0.42, 0.64, 1.01, 1.21, 1.18, 1, 0.91,
              0.92, 0.94, 0.97, 1.02, 1.11, 1.22, 1.28, 1.23, 1.11, 1.04, 0.96, 0.85],
    walking: [0.61, 0.43, 0.31, 0.24, 0.2, 0.28, 0.48, 0.69, 0.78, 0.75, 0.69, 0.61,
              0.56, 0.49, 0.46, 0.5, 0.59, 0.72, 0.86, 0.97, 1, 0.98, 0.9, 0.76],
  },
};

// each hourly bin represents its midpoint. interpolate over midnight too.
export function activityAt(hour, city = place.city) {
  const profile = profiles[city];
  if (!profile || !Number.isFinite(hour)) return { traffic: 1, walking: 1 };
  const time = (((hour - 0.5) % 24) + 24) % 24;
  const i = Math.floor(time), j = (i + 1) % 24, t = time - i;
  const blend = (values) => values[i] + (values[j] - values[i]) * t;
  return { traffic: blend(profile.traffic), walking: blend(profile.walking) };
}
