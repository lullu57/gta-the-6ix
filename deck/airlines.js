// airport defaults represent local operators. the simulation still has two handling classes.
function jet(id, name, type, colour, registration, short = name) {
  return { id, name, short, jet: true, type, model: type, pod: colour, tip: colour, registration };
}

const delta = jet("delta", "Delta", "A220-300", 0x12264e, "N302DU");
const united = jet("united", "United", "737-800", 0x0054c9, "N76505");
const jets = {
  YYZ: jet("canada", "Air Canada", "A220-300", 0x15191c, "C-GROV"),
  BEY: jet("mea", "Middle East Airlines", "A320-200", 0xf8fafc, "T7-MRF", "MEA"),
  DXB: jet("emirates", "Emirates", "A380-800", 0xfafafa, "A6-EOE"),
  DWC: {
    ...jet("skycargo", "Emirates SkyCargo", "777-300ER", 0xfafafa, "A6-EBK", "SkyCargo"),
    model: "777-300ERSF",
    cargo: true,
  },
  JFK: delta,
  LGA: delta,
  EWR: united,
  YYC: { ...jet("westjet", "WestJet", "737-800", 0xf1f3f5, "C-FUJR"), tip: 0x007c89 },
  SFO: united,
  OAK: jet("southwest", "Southwest", "737-800", 0x294bb1, "N8575Z"),
};
const prop = {
  id: "tour",
  jet: false,
  name: "Free flight",
  short: "Prop",
  type: "Dash 8-400",
  model: "Dash 8-400",
  tip: 0x12264e,
};
const porter = { ...prop, id: "porter", name: "Porter", short: "Porter", registration: "C-GLQK" };
const generic = jet("generic", "Free flight", "A220-300", 0x263e5a, undefined, "Jet");

export function airlineFor(airport, isJet) {
  if (!isJet) return airport === "YTZ" ? porter : prop;
  return jets[airport] ?? generic;
}

export function flightAirline(airport, pose, previous) {
  // a manual landing can change the runway under us. retain the departing aircraft through rollout.
  if (pose.state === 4 && previous?.jet === pose.jet && previous.airline) return previous.airline;
  return airlineFor(airport, pose.jet);
}
