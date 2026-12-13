import * as courses from "./courses.js";
import { citySigns } from "./signs.js";

export const place = {
  ...courses,
  title: "Beirut Drive",
  city: "Beirut",
  plate: "LIBAN",
  prefixes: ["B", "B", "G", "B", "J", "B", "Z", "B"],
  slogan: "LEBANON",
  district: "Beirut",
  key: "beirut-drive",
  latitude: 33.8938,
  longitude: 35.5018,
  timeZone: "Asia/Beirut",
  utcOffset: 3,
  startHour: 17.5,
  routeLabel: "Martyrs’ Square",
  intro: [-0.09, 0.035],
  portraitYaw: -0.1,
  tower: [425, 2918, 60],
  towerName: "Pigeon Rocks",
  taxis: false,
  flight: false,
  rail: false,
  surveys: false,
  ghosts: false,
  citySigns,
};
