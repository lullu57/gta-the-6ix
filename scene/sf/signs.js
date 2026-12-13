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
  settings.quartz = { ...settings.concrete, color: 0xfff8e7 };
  settings.ferrystone = { ...settings.concrete, color: 0xb39f83 };
  settings.ferrylight = { color: 0xffdeac, emissive: 0xffbf65 };
  settings.copper = { color: 0x42776e, metalness: 0.51, roughness: 0.46 };
  settings.pyramidglass = { color: 0x253842, metalness: 0.7, roughness: 0.18 };
  settings.bayglass = { ...settings.entryglass, color: 0x89b5ca, roughness: 0.15, envMapIntensity: 1.62 };
  settings.crown = { ...settings.bayglass, emissive: 0x478eb3, emissiveIntensity: 0.9 };
  const name = canvasMap(1280, 256, (c, w, h) => {
    c.fillStyle = "#918574";
    c.fillRect(0, 0, w, h);
    c.textAlign = "center";
    c.font = "bold 86px Georgia";
    c.letterSpacing = "8px";
    c.fillStyle = "#ffeed5";
    c.fillText("PORT OF", w / 2, 108);
    c.fillText("SAN FRANCISCO", w / 2, 208);
  });
  const clock = canvasMap(512, 512, (c) => {
    c.translate(256, 256);
    function disc(radius, tone) {
      c.fillStyle = tone;
      c.beginPath();
      c.arc(0, 0, radius, 0, 2 * Math.PI);
      c.fill();
    }
    disc(253, "#504432");
    disc(240, "#c5b790");
    disc(232, "#232322");
    disc(219, "#fff6d9");
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#1f2122";
    c.font = "bold 45px Georgia";
    for (let i = 0; i < 60; i++) {
      if (i % 5 === 0)
        c.fillText(
          ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"][i / 5],
          0,
          -169,
        );
      c.fillRect(-2, -216, 4, i % 5 ? 9 : 18);
      c.rotate(Math.PI / 30);
    }
    c.rotate(-1.03);
    c.fillRect(-10, -143, 20, 166);
    c.rotate(2.12);
    c.fillRect(-6, -177, 12, 198);
    disc(18, "#1f2122");
  });
  for (const [key, map] of [
    ["portclock", clock],
    ["portname", name],
  ])
    settings[key] = { map, emissive: 0xffefc4, emissiveMap: map, emissiveIntensity: 0.5, alphaTest: 0.5 };
}
