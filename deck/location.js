// the web and simulation packages use one city per build.
const pizzeria = { x: -1486, z: 1763.27, title: "Bitondo’s", facade: [-1490.28, 1754.35] };

export const place = {
  title: "GTA: The 6ix",
  city: "Toronto",
  plate: "ONTARIO",
  prefixes: ["CN", "YYZ", "TO", "GTA", "ON", "WST", "EAS", "TOR"],
  slogan: "YOURS TO DISCOVER",
  district: "Downtown Toronto",
  key: "toronto-drive",
  latitude: 43.6407061,
  longitude: -79.3915229,
  timeZone: "America/Toronto",
  startHour: 15,
  start: [21.745, -268.604],
  heading: -0.47884,
  pizzeria,
  // the landing page chooses a named stop. the road picker finds a clear lane,
  // including on mill street outside the pedestrian-only distillery district.
  starts: [
    { id: "drift", road: { x: -1133, z: -2600 } },
    { id: "yonge", road: { x: -1696, z: -872 } },
    { id: "union", road: { x: -571.38, z: -952.71 }, station: "Union" },
    { id: "flight", departure: "bishop" },
    { id: "bitondos", road: pizzeria },
  ],
  destination: [-1696.5, -866.4],
  destinationName: "Eaton Centre",
  routeLabel: "Eaton",
  intro: [-0.54, 0.545],
  tower: [-209, -357, 551],
  towerName: "CN Tower",
  flight: true,
  rail: true,
  surveys: true,
  ghosts: true,
};
