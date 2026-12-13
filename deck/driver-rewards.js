// the licence and every vehicle use the same permanent driver number.
const editions = [
  { last: 100, tier: "original", label: "Original 100", background: "#10131C", foreground: "#FFDA85", accent: "#E9B347" },
  { last: 1000, tier: "founder", label: "Founding Driver", background: "#FBD174", foreground: "#201809", accent: "#875110" },
  { last: 10000, tier: "early", label: "Early Adopter", background: "#DBE5F0", foreground: "#1B283D", accent: "#536884" },
  { last: Infinity, tier: "resident", label: "Resident", background: "#FFFDF5", foreground: "#152F75", accent: "#365FB2" },
];

export function driverReward(number) {
  if (!Number.isSafeInteger(number) || number < 1) return null;
  const { tier, label, background, foreground, accent } = editions.find(item => number <= item.last);
  return { tier, label, background, foreground, accent, serial: String(number).padStart(4, "0") };
}
