import { canvasMap } from "./surfaces.js";

// one shared led atlas. artwork is original, not a snapshot of current tenants.
const posters = [
  ["#d11921", "#800419", "white", "", "TIMES", "SQUARE", "NEW YORK CITY"],
  ["#0057df", "#09093c", "#fff", "NEW YORK   /   FM", "98.7", "", "LIVE ON AIR"],
  ["#5d15dc", "#120132", "#e8fa18", "WEST 46TH", "BROAD", "WAY", "THEATRE DISTRICT"],
  ["#309ca7", "#001e57", "#fff", "NYC   /   24 HRS", "BEYOND", "", "ONE WORLD   •   ONE CITY"],
  ["#ed8748", "#e73a34", "#161316", "THE MUSICAL", "JAZZ", "CLUB", "NIGHTLY ON 44TH"],
  ["#091837", "#101722", "#fcfdff", "ON STAGE    /    NEW YORK", "MIDNIGHT", "", "A SHOW IN LIGHTS"],
  ["#ff1b48", "#41031e", "#ffeae3", "ON BROADWAY", "AFTER", "HOURS", "OPEN ALL NIGHT"],
  ["#f4c332", "#e86725", "#110d28", "NEW YORK CITY", "EXPRESS", "", "LOCAL  /  7 AV"],
  ["#0a2198", "#8819b8", "#ffdcf7", "LIVE  •  IN CONCERT", "NOVA", "", "WORLD TOUR"],
  ["#01acdb", "#067bd1", "white", "ATLANTIC", "BLUE", "SKY", "FLY NEW YORK"],
  ["#f40c28", "#850113", "#fff", "LIVE   /   MIDTOWN", "NEW YORK", "", "CITY NEWS   •   24/7"],
  ["#0c1826", "#023e44", "#8af9e0", "ON THE AVENUE", "FIFTH", "", "NEW YORK"],
  ["#fdf6ec", "#bdc0bb", "#141218", "THE JOURNAL", "SUNDAY", "", "NEW YORK EDITION"],
  ["#4007fc", "#044dbe", "white", "PRESENTS", "ON STAGE", "", "IN TIMES SQUARE"],
  ["#543526", "#271709", "#ffd88d", "", "GRAND CENTRAL TERMINAL", "", ""],
  ["#050d1b", "#060510", "#ffdf65", "", "BROADWAY    •    LIVE", "", ""],
];

function artwork(ctx, [bg, end, fg, top, line, second, base], i) {
  const gradient = ctx.createLinearGradient(0, 0, 432, 512);
  gradient.addColorStop(0, bg);
  gradient.addColorStop(1, end);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);
  ctx.textAlign = "center";
  if (i < 14) {
    ctx.save();
    if (i === 5 || i === 2 || i === 8) {
      // a radiating half-tone tunnel of stage lights.
      ctx.translate(i === 2 ? 368 : 254, 208);
      for (let j = 1; j <= 28; j++) {
        ctx.rotate(0.09);
        const r = 7 * j;
        for (let k = 0; k < 36; k++) {
          const a = (k * Math.PI) / 18;
          ctx.fillStyle = ["#44d8ff", "#765aff", "#ec4af7", "#ff408a"][Math.floor(j / 7) % 4];
          ctx.beginPath();
          ctx.arc(1.77 * r * Math.sin(a), r * Math.cos(a), j * 0.18, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    } else if (i === 0 || i === 10) {
      ctx.fillStyle = i === 0 ? "#ffffff52" : "#ffffff26";
      for (let n = 0; n < 21; n++) {
        const h = 60 + 100 * Math.sin(11.1 * n) ** 2;
        ctx.fillRect(n * 25, 500 - h, 23, h + 16);
      }
      ctx.fillRect(339, 284, 34, 144);
      ctx.fillRect(346, 250, 20, 70);
      ctx.fillRect(353, 196, 6, 110);
      ctx.fillRect(117, 321, 30, 93);
      ctx.fillRect(130, 256, 4, 82);
    } else if (i === 4 || i === 7 || i === 12) {
      ctx.translate(400, 168);
      ctx.rotate(0.4);
      ctx.fillStyle = "#fff585b0";
      ctx.beginPath();
      ctx.arc(0, 0, 166, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#17021933";
      for (let k = 0; k < 12; k++) ctx.fillRect(-440, k * 19, 700, 7);
    } else if (i === 11) {
      // brass pinstriping frames the art deco department store board.
      ctx.strokeStyle = "#ebab54";
      ctx.lineWidth = 3;
      for (let j = 0; j < 3; j++) {
        const m = j * 7;
        ctx.strokeRect(m + 8, m + 78, 496 - m * 2, 340 - m * 2);
      }
    } else if (i === 9 || i === 3) {
      ctx.fillStyle = "#86f8ff20";
      for (let j = 0; j < 7; j++) {
        ctx.beginPath();
        ctx.arc(i === 9 ? 385 : 144, 456 + j * 30, 335 + j * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = 0.48;
      ctx.translate(409, 216);
      ctx.rotate(0.61);
      ctx.strokeStyle = i === 6 ? "#ffa629" : "#88faf4";
      for (let k = 0; k < 15; k++) {
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(0, -k * 2, 20 + k * 12, 100 + k * 21, 0.021 * k, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  const serif = i === 11 || i === 12 || i === 14;
  function label(text, y, size, weight = 900, spacing = 0) {
    if (!text) return;
    ctx.save();
    ctx.font = weight + " " + size + "px " + (serif ? "Georgia" : "Arial");
    ctx.letterSpacing = spacing + "px";
    ctx.fillStyle = fg;
    ctx.shadowColor = fg.startsWith("#1") ? "transparent" : "#0b071881";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 3;
    ctx.fillText(text, 256, y, 466);
    ctx.restore();
  }
  if (i >= 14) {
    ctx.fillStyle = fg;
    ctx.fillRect(0, 14, 512, 8);
    ctx.fillRect(0, 490, 512, 8);
    label(line, 370, 314, 700, 4);
  } else if (i === 0) {
    // the adjoining rooftop masks the lower left on the seventh avenue approach.
    ctx.save();
    ctx.scale(1, 0.69);
    label(line, 127, 146, 900, -5);
    label(second, 255, 146, 900, -5);
    ctx.restore();
    label(base, 225, 32, 700, 4);
  } else {
    label(top, 62, 32, 700, 4);
    label(line, second ? 241 : 320, second ? 146 : 192, serif ? 400 : 900, -5);
    label(second, 376, 146, 900, -5);
    label(base, 467, 32, 700, 4);
  }
  ctx.fillStyle = "#02041a27";
  for (let y = 0; y < 512; y += 4) ctx.fillRect(0, y, 512, 1);
}

export function citySigns(settings) {
  const map = canvasMap(2048, 2048, (ctx) => {
    posters.forEach((ad, i) => {
      ctx.save();
      ctx.translate((i % 4) * 512, Math.floor(i / 4) * 512);
      ctx.beginPath();
      ctx.rect(0, 0, 512, 512);
      ctx.clip();
      artwork(ctx, ad, i);
      ctx.restore();
    });
  });
  settings.midtownled = {
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 1.24,
    roughness: 0.42,
    color: 0x484848,
    toneMapped: false,
  };
  settings.marblelight = {
    color: 0xebebe4,
    emissive: 0xffecce,
    emissiveIntensity: 0.78,
  };
}
