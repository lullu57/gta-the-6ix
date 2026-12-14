import { canvasMap } from "./surfaces.js";
import { shopfronts } from "./shopfronts.js";

export function citySigns(settings) {
  const shops = shopfronts(canvasMap);
  settings.shopfront = {
    map: shops,
    emissiveMap: shops,
    emissive: 0xfff4e8,
    emissiveIntensity: 0.52,
    roughness: 0.29,
  };
  settings.pyramidglass = { color: 0x295665, metalness: 0.64, roughness: 0.18, envMapIntensity: 1.3 };
  settings.gulfglass = { color: 0x5e8c9c, metalness: 0.64, roughness: 0.2, envMapIntensity: 1.5 };
  settings.bayglass = { color: 0x463e3c, metalness: 0.6, roughness: 0.22 };
  settings.foothillstone = { ...settings.concrete, color: 0xa85848 };
  settings.sky360 = {
    color: 0xde1f17,
    metalness: 0.2,
    roughness: 0.48,
    emissive: 0xb10e08,
    emissiveIntensity: 0.35,
  };
  settings.cloudlight = { color: 0xffedc7, emissive: 0xffdba0, emissiveIntensity: 1.12 };
  const lettering = canvasMap(1280, 128, (c, w, h) => {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 104px Arial, sans-serif";
    c.letterSpacing = "12px";
    c.fillStyle = "#fff";
    c.fillText("CALGARY TOWER", w / 2, h / 2 + 5);
  });
  settings.towername = {
    map: lettering,
    emissive: 0xfff7e7,
    emissiveMap: lettering,
    emissiveIntensity: 0.68,
    alphaTest: 0.5,
  };
}
