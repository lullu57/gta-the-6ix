// the web and simulation packages use one city per build.
const pizzeria = { x: -1486, z: 1763.27, title: "Bitondo’s", facade: [-1490.28, 1754.35] };
const stGeorge = { x: -2315.57, z: 470.03 };

// the gps ends on a street, even when the best view is across a lawn or a beach.
const sights = [
  {
    id: "uoft", title: "University of Toronto", label: "U of T", subtitle: "University College · Front Campus",
    road: stGeorge, walk: [-2355, 300], facade: [-2425.3, 319.9], pitch: 0.17,
  },
  {
    id: "tmu", title: "Toronto Metropolitan University", label: "TMU", subtitle: "Student Learning Centre · Yonge St",
    road: { x: -1840.16, z: -820.54 }, facade: [-1880, -836], pitch: 0.2,
  },
  {
    id: "lake-devo", title: "Kerr Hall", label: "Lake Devo", subtitle: "TMU · Lake Devo",
    road: { x: -1932.17, z: -1099.56 }, walk: [-1854, -927], facade: [-1928.7, -1004], pitch: 0.1,
  },
  {
    id: "allan-gardens", title: "Allan Gardens", subtitle: "Palm House · Conservatory",
    road: { x: -2304.4, z: -1323.87 }, walk: [-2356, -1404], facade: [-2337.8, -1346.6], pitch: 0.13,
  },
  {
    id: "queens-park", title: "Queen’s Park", subtitle: "Legislative Building · South lawn",
    road: { x: -2221.04, z: -19.02 }, walk: [-2305, -27], facade: [-2379, -6], pitch: 0.15,
  },
  {
    id: "berczy", title: "Berczy Park", subtitle: "Dog fountain · Wellington St E",
    road: { x: -851.12, z: -1329.96 }, walk: [-823, -1311], facade: [-809.1, -1315.1], pitch: 0.13,
  },
  {
    id: "harbourfront", title: "Harbourfront Centre", label: "Harbourfront", subtitle: "Queens Quay West · Waterfront",
    road: { x: 127.95, z: -677.24 }, facade: [161, -682], pitch: 0.1,
  },
  {
    id: "hto", title: "HTO Park", subtitle: "Yellow umbrellas · Lake Ontario",
    road: { x: 244.95, z: -241.3 }, walk: [344, -287], facade: [367, -297], pitch: -0.06,
  },
  { id: "bitondos", title: pizzeria.title, subtitle: "Pizzeria · Little Italy", road: pizzeria, facade: pizzeria.facade },
  { id: "yonge", title: "Yonge & Dundas", label: "Eaton Centre", subtitle: "Eaton Centre · Yonge St", road: { x: -1696.07, z: -872.22 } },
  {
    id: "city-hall", title: "Nathan Phillips Square", label: "City Hall", subtitle: "Toronto sign · Queen St W",
    road: { x: -1200.51, z: -627.63 }, facade: [-1297.45, -640.4], pitch: 0.13,
  },
  {
    id: "front", title: "Union Station", subtitle: "Great Hall · Front St W",
    road: { x: -547.62, z: -870.12 }, facade: [-521.4, -873.16], pitch: 0.17,
  },
  { id: "drift", title: "Distillery District", label: "Distillery", subtitle: "Mill Street", road: { x: -1133, z: -2600 } },
  { id: "kensington", title: "Kensington Market", label: "Kensington", subtitle: "Augusta Ave", road: { x: -1568.13, z: 854.54 } },
];

// a blank id keeps the original bremner opening shot. shared walking and
// transit links have their own starts, separate from the road outside.
const spawns = [
  { id: "", title: "CN Tower", street: "Bremner Boulevard" },
  { id: "yonge", title: "Yonge & Dundas", street: "Eaton Centre" },
  { id: "city-hall", title: "Nathan Phillips Square", street: "Queen Street West" },
  { id: "harbourfront", title: "Harbourfront", street: "Queens Quay West" },
  { id: "drift", title: "Distillery District", street: "Mill Street" },
  { id: "front", title: "Union Station", street: "Front Street West" },
  { id: "kensington", title: "Kensington Market", street: "Augusta Avenue" },
  { id: "st-george", title: "University of Toronto", street: "St. George Street" },
  { id: "tmu", title: "TMU", street: "Student Learning Centre" },
];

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
  sights,
  spawns,
  // the landing page chooses a named stop. the road picker finds a clear lane,
  // including on mill street outside the pedestrian-only distillery district.
  starts: [
    { id: "st-george", road: stGeorge },
    { id: "union", road: { x: -571.38, z: -952.71 }, station: "Union" },
    { id: "flight", departure: "bishop" },
    ...sights.map((site) => ({ id: site.id, road: site.road, site })),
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
