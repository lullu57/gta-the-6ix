// the garage and room relay share the same finishes and model ids.
export const vehicles = [
  ["gt", "Vector GT", "Sport coupe", "Quick shifts, sharp turn-in", "#dc283a"],
  ["sedan", "Avenue S", "Sedan", "Balanced grip and power", "#6899c7"],
  ["trail", "Highland", "Crossover", "Softer ride, heavier steering", "#f6fbfc"],
  ["track", "Vector R", "Track edition", "Rear wing, race brakes and shorter shifts", "#ff751e"],
];

export const finishes = [
  ["Carmine", "#dc283a"],
  ["Cobalt", "#2852db"],
  ["Papaya", "#ff751e"],
  ["Juniper", "#158577"],
  ["Glacier", "#f6fbfc"],
  ["Solar", "#ffca28"],
  ["Storm", "#6899c7"],
  ["Graphite", "#343b48"],
];

export const isPaint = hex => finishes.some(([, color]) => color === hex);
