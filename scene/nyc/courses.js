// local positions in metres south and west of times square.
export const start = [-111.955, -54.76];
export const heading = 2.0789617;
export const destination = [1015.72, -18.88];
export const destinationName = "Empire State";
const grandCentral = [650, -676];
export const landmarks = [
  [...destination, destinationName],
  [14.04, 15.17, "Times Square"],
  [-828.12, -847.14, "Central Park"],
  [-1089.36, -288.19, "Columbus Circle"],
  [-257.95, -448.15, "Radio City"],
  [...grandCentral, "Grand Central"],
  [397.58, -85.05, "Bryant Park"],
  [851.27, 792.62, "Penn Station"],
  [1007.62, -1321.22, "United Nations"],
  [-463.15, 661.32, "Hell’s Kitchen"],
];
export const streets = [
  "7th Ave",
  "West 42nd St",
  "East 42nd St",
  "5th Ave",
  "6th Ave",
  "West 34th St",
  "East 34th St",
  "8th Ave",
  "West 57th St",
  "East 57th St",
  "Broadway",
  "Madison Ave",
  "Lexington Ave",
  "Park Ave",
  "3rd Ave",
  "9th Ave",
  "West 50th St",
  "East 50th St",
  "10th Ave",
  "West 46th St",
  "Central Park South",
];
export const trials = [
  ["eaton", destinationName, [start, [766, 432], destination]],
  ["quay", "Times Square", [start, [282, 164]]],
  ["circuit", "Midtown circuit", [start, [766, 432], [900, 190], [-714, -701], [-847, -461], start]],
];
export const entries = [
  {
    id: "seventh",
    name: "Seventh Sprint",
    district: "Times Square",
    difficulty: "rookie",
    brief:
      "Launch down Seventh Avenue through the lights of Times Square. Keep your line all the way to Penn Station.",
    points: [
      [-795.28, -432.98],
      [945.18, 531.35],
    ],
  },
  {
    id: "crosstown",
    name: "Crosstown Dash",
    district: "Penn District",
    difficulty: "rookie",
    brief: "Turn up Eighth Avenue and take 42nd Street past Bryant Park. First to Grand Central wins.",
    points: [[511.77, 889.81], [633, 672], [74, 362], grandCentral],
  },
  {
    id: "lex",
    name: "Lex Express",
    district: "Midtown East",
    difficulty: "club",
    brief: "Carry speed down Lexington, brake hard for 34th Street and race back up Madison Avenue.",
    points: [
      [-279.39, -1350.49],
      [1277, -486],
      [1125, -214],
      [352, -645],
      [125, -235],
    ],
  },
  {
    id: "bryant",
    name: "Bryant Circuit",
    district: "Bryant Park",
    difficulty: "club",
    laps: 2,
    brief:
      "Two laps around Bryant Park. Find a gap on 42nd Street before the narrow return through the Garment District.",
    points: [
      [455.73, -53.38],
      [340, -117],
      [491, -390],
      [702, -272],
      [551, -1],
      [455.73, -53.38],
    ],
  },
  {
    id: "westside",
    name: "West Side Run",
    district: "Hell’s Kitchen",
    difficulty: "pro",
    brief:
      "Thread the west side from Tenth Avenue to the theaters. Swing left onto 42nd Street and sprint toward Rockefeller Center.",
    points: [
      [-226.71, 822.72],
      [-1031, 377],
      [-899, 137],
      [-481, 368],
      [-216, -112],
      [207, 122],
      [340, -117],
      [-153, -390],
    ],
  },
  {
    id: "midtown",
    name: "The City Final",
    district: "Central Park",
    difficulty: "pro",
    unlock: 8,
    brief:
      "Start along Central Park and run the full width of Midtown. Save one last pass for the finish at Grand Central.",
    points: [
      [-1026.33, -1231.45],
      [-564, -973],
      [-1113, 18],
      [-59, 603],
      [207, 122],
      [766, 432],
      [1125, -214],
      [5, -837],
      [156, -1109],
      [718, -798],
      grandCentral,
    ],
  },
  {
    id: "lasttrain",
    name: "Last Train",
    district: "Times Square",
    type: "delivery",
    limit: 85,
    objective: "Train departure",
    brief:
      "Your passenger needs the last train out. Turn left at 42nd and get to Grand Central before the doors close.",
    points: [start, [207, 122], grandCentral],
  },
  {
    id: "museum",
    name: "On Loan",
    district: "Penn District",
    type: "fragile",
    limit: 168,
    brief:
      "A sculpture just arrived at Penn Station. Get it to the Museum of Modern Art on 53rd Street without cracking the crate.",
    points: [
      [789.7, 758.36],
      [-766, -104],
      [-350, -854],
      [-279, -815],
      [-348, -691],
    ],
  },
  {
    id: "sixth",
    name: "Sixth Gear",
    district: "NoMad",
    type: "speed",
    target: 135,
    brief:
      "Run north on Sixth Avenue and hit 135 km/h. Earn extra stars at 155 and 175 km/h. Try clear weather for top speed.",
    points: [
      [1296.78, 412.08],
      [-780, -738],
    ],
  },
  {
    id: "backstage",
    name: "Backstage Drift",
    district: "Hell’s Kitchen",
    type: "drift",
    target: 2,
    brief:
      "Bank two seconds of slides around the theater blocks. Tap Space on entry, then steer into the slide. Scrapes don’t count.",
    points: [
      [-731.09, 229.82],
      [-481, 368],
      [-348, 128],
      [-557, 13],
      [-823, 492],
      [-1031, 377],
      [-766, -104],
      [-979, -222],
      [-1113, 18],
      [-995, 85],
    ],
  },
  {
    id: "encore",
    name: "Encore",
    district: "Turtle Bay",
    type: "fragile",
    limit: 155,
    brief:
      "A vintage microphone is due at Radio City before the curtain goes up. Keep the case intact through every turn.",
    points: [
      [440, -1378],
      [896, -1123],
      [565, -525],
      [-65, -875],
      [-292, -467],
    ],
  },
  {
    id: "calltime",
    name: "Call Time",
    district: "Murray Hill",
    type: "shuttle",
    limit: 190,
    brief:
      "Stop at Herald Square and Penn Station to pick up the crew, then head uptown to the theater district.",
    points: [
      [1336.7, -597.95],
      [880, 220],
      [650, 680],
      [-479, 47],
    ],
  },
];
