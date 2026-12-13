// game coordinates in metres south and west of the beirut map origin.
export const start = [569.64, 2683.56];
export const heading = -2.2686947;
export const destination = [-207.43, -452.42];
export const destinationName = "Martyrs’ Square";

const manara = [-702.47, 2844.89];
const aub = [-938.26, 1693.44];
const bay = [-926.39, 271.7];
const museum = [1678.07, -1221.49];
const fakhreddine = [-626.42, 587.61];

export const landmarks = [
  [...destination, destinationName],
  [426.35, 2750.05, "Pigeon Rocks"],
  [...aub, "AUB"],
  [...bay, "Zaitunay Bay"],
  [...museum, "National Museum"],
  [2546.07, -1155.58, "Horsh Beirut"],
  [-218.48, 1886.69, "Hamra"],
  [1665.02, 1930.93, "Ramlet el Bayda"],
  [199.81, -1784.42, "Achrafieh"],
  [-335.4, -2155.73, "Mar Mikhael"],
];
export const streets = [
  "Général de Gaulle Ave",
  "Hamra St",
  "Bliss St",
  "Ave de Paris",
  "Charles Malek Ave",
  "Armenia St",
  "Saëb Salam Blvd",
  "Bechara El Khoury Road",
  "Damascus Road",
  "Corniche Pierre Gemayel",
  "Minet El-Hosn St",
  "George Haddad St",
  "Fakhreddine St",
  "Elias Sarkis Ave",
  "Sami El Solh Ave",
  "Independence Ave",
  "Ave Rafic Hariri",
  "Salim Salam Ave",
  "Abdallah El-Yafi Ave",
];

// the three solo modes use fixed ids shared by the simulation and race menu.
export const trials = [
  ["eaton", destinationName, [start, manara, aub, bay, destination]],
  ["quay", "Raouché sprint", [start, [249.13, 2778.5]]],
  [
    "circuit",
    "West Beirut loop",
    [start, manara, aub, fakhreddine, [1034.96, 402.89], [1467.84, 963.77], start],
  ],
];

export const entries = [
  {
    id: "ring",
    name: "The Ring",
    district: "Downtown",
    difficulty: "rookie",
    brief:
      "Take the Ring east to Achrafieh. Hold the inside through the long bend and draft the leader on Charles Malek.",
    points: [
      [-32.71, 202.36],
      [205.9, -2038.92],
    ],
  },
  {
    id: "corniche",
    name: "Corniche Run",
    district: "Ain el Mreisseh",
    difficulty: "rookie",
    brief:
      "Follow the sea around Manara. Brake before the tight bend at the headland and pass the rocks on the run south.",
    points: [
      [-989.79, 1800.68],
      [-716.71, 2856.35],
      [931.38, 2314.47],
    ],
  },
  {
    id: "port",
    name: "Port to River",
    district: "Karantina",
    difficulty: "club",
    brief:
      "Build a lead along Charles Hélou. Take the exit into Karantina and race south along the Beirut River.",
    points: [
      [-337.22, -1022.8],
      [-590.86, -2387.54],
      [409.43, -2888.2],
      [1301.74, -2415.86],
    ],
  },
  {
    id: "square",
    name: "Square Circuit",
    district: "Martyrs’ Square",
    difficulty: "club",
    laps: 2,
    brief:
      "Two laps from Martyrs’ Square through Downtown. Get a clean exit onto George Haddad before the turn back toward the square.",
    points: [destination, [170.63, -411.83], [-175.88, -687.54], destination],
  },
  {
    id: "bliss",
    name: "Bliss After Hours",
    district: "Ras Beirut",
    difficulty: "pro",
    brief:
      "Race past the university gates on Bliss Street. Watch for the sharp turn onto the Corniche, then chase the leaders down Saëb Salam.",
    points: [
      [-591.3, 1607.75],
      [-479.3, 2741.62],
      [211.01, 2834.57],
      [1283.67, 1715.53],
      [1588.6, 667.41],
    ],
  },
  {
    id: "beirut",
    name: "Beirut Grand Prix",
    district: "Ramlet el Bayda",
    difficulty: "pro",
    unlock: 8,
    brief:
      "Start by the beach, sweep around Raouché and cut across the Ring. Save a last burst of speed for the port road.",
    points: [
      [1665.02, 1930.93],
      manara,
      aub,
      fakhreddine,
      [109.13, -133.67],
      [-175.88, -687.54],
      [-544.99, -2003.63],
    ],
  },
  {
    id: "sail",
    name: "Casting Off",
    district: "Raouché",
    type: "delivery",
    limit: 210,
    objective: "Boat departure",
    brief:
      "A skipper left the keys at a café in Raouché. Take the coast road to Zaitunay Bay before the boat is due out.",
    points: [start, manara, aub, bay],
  },
  {
    id: "mosaic",
    name: "Piece by Piece",
    district: "Verdun",
    type: "fragile",
    limit: 186,
    brief:
      "Deliver the restored mosaic to the National Museum. Ease off the throttle before the bends to keep every tile in place.",
    points: [[1283.67, 1715.53], museum],
  },
  {
    id: "river",
    name: "River Express",
    district: "Beirut River",
    type: "speed",
    target: 135,
    brief:
      "Reach 135 km/h on Corniche Pierre Gemayel. The long stretch along the river is your chance to earn extra stars at 155 and 175.",
    points: [
      [-213.26, -3125.84],
      [1648.25, -1421.79],
    ],
  },
  {
    id: "monot",
    name: "Monot Drift",
    district: "Monot",
    type: "drift",
    target: 2,
    brief:
      "Leave Damascus Road and link the tight turns in Monot. Hold two seconds of clean slides in total. Tap Space to start a slide.",
    points: [
      [1008.73, -746.35],
      [506.28, -462.5],
      [160.61, -719.91],
      [198.25, -1208.63],
    ],
  },
  {
    id: "glass",
    name: "Hand Blown",
    district: "Badaro",
    type: "fragile",
    limit: 145,
    brief:
      "A glassblower’s new lamps are packed in the boot. Carry them past the Palace of Justice without a knock.",
    points: [
      [2413.31, -1430.38],
      [1505.01, -2016.43],
      [1022.54, -2645.24],
    ],
  },
  {
    id: "session",
    name: "Soundcheck",
    district: "Mar Mikhael",
    type: "shuttle",
    limit: 170,
    brief:
      "Collect the drummer and the bass player on Armenia Street. Stop at both pickups, then get the band to Gemmayzeh.",
    points: [
      [-256.34, -3010.48],
      [-391.07, -2435.81],
      [-225.77, -1897.41],
      [-227.62, -925.85],
    ],
  },
];
