// measured street nodes in metres south and west of the burj khalifa.
export const start = [-411.98, -280.62];
export const heading = 2.14054;
export const destination = [-244.07, 17.62];
export const destinationName = "Burj Khalifa";
const mall = [-318.26, -196.15],
  opera = [196.3, 473.83],
  fountain = [724.83, -28.26],
  bay = [1430.09, -520.74];
const marasi = [867.35, -945.67],
  boulevard = [598.13, 322.72],
  souk = [322.61, -695.59];
export const landmarks = [
  [...destination, destinationName],
  [...mall, "Dubai Mall"],
  [...opera, "Dubai Opera"],
  [...fountain, "Burj Lake"],
  [...bay, "Business Bay"],
  [...marasi, "Marasi Drive"],
  [-311.52, 355.1, "Sky Views"],
  [-1148.35, -461.81, "Index Tower"],
  [1063.09, 818.5, "Bay Avenue"],
  [141.6, 1026.41, "Sheikh Zayed Rd"],
];
export const streets = [
  "Sheikh Mohammed bin Rashid Blvd",
  "Burj Khalifa St",
  "Marasi Drive",
  "Sheikh Zayed Road",
  "Al Mustaqbal St",
  "Al Ohood St",
  "Al Asayel St",
  "Financial Center St",
  "Al Safa St",
  "Happiness St",
];
export const trials = [
  ["eaton", destinationName, [start, destination]],
  ["quay", "Burj Lake", [start, fountain]],
  ["circuit", "Downtown circuit", [start, [544.35, -381.66], start]],
];
export const entries = [
  {
    id: "crescent",
    name: "Crescent Run",
    district: "Downtown",
    difficulty: "rookie",
    brief:
      "Carry your speed around the long curve past the Opera. Finish before the road turns back toward the lake.",
    points: [destination, boulevard],
  },
  {
    id: "marasi",
    name: "Canal Sprint",
    district: "Business Bay",
    difficulty: "rookie",
    brief: "Follow the waterfront on Marasi Drive. Leave room to pass on the sweeping final bend.",
    points: [marasi, bay],
  },
  {
    id: "skyline",
    name: "Skyline Dash",
    district: "Al Wasl",
    difficulty: "club",
    brief: "Start below the glass towers and follow Al Mustaqbal Street toward Business Bay.",
    points: [
      [-11.31, 531.53],
      [857.84, 1244.33],
    ],
  },
  {
    id: "dubailoop",
    name: "The Lake Circuit",
    district: "Downtown",
    difficulty: "club",
    laps: 2,
    brief: "Two laps around the lake and Dubai Mall. Save a clean exit for the turn back onto the boulevard.",
    points: [fountain, start, fountain],
  },
  {
    id: "switch",
    name: "Across the Bay",
    district: "Business Bay",
    difficulty: "pro",
    brief: "Thread the crossings between Al Mustaqbal and Marasi Drive. Brake early before the last right.",
    points: [[613.07, 1034.82], marasi],
  },
  {
    id: "emirate",
    name: "Desert Crown",
    district: "Al Satwa",
    difficulty: "pro",
    unlock: 8,
    brief:
      "Launch on Happiness Street, cross the interchange and head downtown. Pass the Opera and sprint east along the lake.",
    points: [[-455.73, 1351.66], boulevard, souk],
  },
  {
    id: "curtain",
    name: "Curtain Call",
    district: "Dubai Opera",
    type: "delivery",
    limit: 72,
    brief: "An orchestra player is late. Take the boulevard to Dubai Opera before the opening note.",
    points: [start, opera],
  },
  {
    id: "perfume",
    name: "Glass and Oud",
    district: "Dubai Mall",
    type: "fragile",
    limit: 149,
    brief: "Collect a perfume shipment at the mall and deliver it to the hotel. Keep the bottles intact.",
    points: [souk, [-1008.3, 1036.42]],
  },
  {
    id: "expressway",
    name: "Desert Express",
    district: "Sheikh Zayed Road",
    type: "speed",
    target: 140,
    brief:
      "Build to 140 km/h on the approach to Financial Center Street. Keep the car steady as the lanes merge.",
    points: [
      [141.6, 1026.41],
      [215.69, -1423.86],
    ],
  },
  {
    id: "crescentdrift",
    name: "Boulevard Slide",
    district: "Burj Lake",
    type: "drift",
    target: 2,
    brief:
      "Bank two seconds of controlled slides on the sweeping bend. Tap the handbrake and countersteer to recover.",
    points: [
      [261.93, 475.88],
      [544.35, -381.66],
    ],
  },
  {
    id: "dhow",
    name: "Harbour Lights",
    district: "Business Bay",
    type: "fragile",
    limit: 183,
    brief: "Bring handblown lanterns to a dinner cruise on Marasi Drive without a scrape.",
    points: [
      [1058.05, 785.69],
      [1232.65, -829.97],
    ],
  },
  {
    id: "shuttle",
    name: "After the Show",
    district: "Downtown",
    type: "shuttle",
    limit: 197,
    brief:
      "Collect two groups on the boulevard before the evening fountain show. Stop inside each marked pickup.",
    points: [[-802.89, -427.55], [-86.63, 342.41], boulevard, [544.35, -381.66]],
  },
];
