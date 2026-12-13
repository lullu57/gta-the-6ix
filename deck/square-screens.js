// eight original campaigns share a single atlas. each pair occupies a 512 px row.
export function squareScreens(canvasMap) {
  return canvasMap(2048, 2048, (c) => {
    let seed = 416;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const tau = Math.PI * 2;
    const silver = ["#505865", "#fff", "#888e93", "#243142", "#9aabba", "#fff"];
    const gold = ["#784317", "#f7c774", "#fff7d7", "#8e4a17", "#f5c57c", "#886227"];
    const ink = "#130f19";
    function gradient(g, colors) {
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }
    const blend = (x, y, w, h, ...colors) => gradient(c.createLinearGradient(x, y, x + w, y + h), colors);
    const glow = (x, y, r, ...colors) => gradient(c.createRadialGradient(x, y, 0, x, y, r), colors);
    function box(fill, x = 0, y = 0, w = 1024, h = 512, r = 0) {
      c.fillStyle = fill;
      if (!r) return c.fillRect(x, y, w, h);
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    }
    function oval(fill, x, y, r, ry = r) {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(x, y, r, ry, 0, 0, tau);
      c.fill();
    }
    function type(text, x, y, size, max, color = "#fff", face = "bold", family = "Arial") {
      c.fillStyle = color;
      c.font = face + " " + size + "px " + family;
      c.fillText(text, x, y, max);
    }
    function tile(i, paint) {
      c.save();
      c.translate((i % 2) * 1024, Math.floor(i / 2) * 512);
      c.beginPath();
      c.rect(0, 0, 1024, 512);
      c.clip();
      paint();
      c.restore();
    }

    // brushed metal travel card
    tile(0, () => {
      box(blend(0, 0, 1024, 320, "#a30026", "#ea0924", "#ff4543"));
      for (let i = 0; i < 19; i++) {
        c.beginPath();
        c.ellipse(952, 580, 608 + i * 10, 312 + i * 6, -0.87, 0, tau);
        c.strokeStyle = "#fff3";
        c.lineWidth = 2;
        c.stroke();
      }
      type("SUMMIT   /   BANK", 54, 80, 34, 412);
      type("Go further.", 46, 286, 105, 414, "#fff", "bold", "Georgia");
      type("World Travel Card", 57, 364, 42, 472, "#fff", "normal");
      c.translate(798, 247);
      c.rotate(-0.56);
      c.shadowColor = "#44000a99";
      c.shadowOffsetY = 28;
      c.shadowBlur = 32;
      box(blend(-235, -160, 440, 312, ...silver), -263, -161, 526, 322, 26);
      c.shadowColor = "transparent";
      box(blend(-186, -157, 370, 312, "#282730", "#555766", "#13131c", "#23232a"), -261, -158, 522, 316, 24);
      for (let i = 0; i < 46; i++) {
        c.beginPath();
        c.arc(-15, 812 + i * 4, 880, 4.45, 5.01);
        c.strokeStyle = "#d9f4ff20";
        c.lineWidth = 1.6;
        c.stroke();
      }
      type("S U M M I T", -227, -87, 32, 267);
      box(blend(-222, -26, 58, 62, ...gold), -224, -28, 68, 52, 9);
      for (const y of [-12, 6]) box("#644d31", -224, y, 68, 2);
      box("#735824", -206, -23, 31, 42, 7);
      box("#ffe2a8", -204, -21, 27, 38, 6);
      type("WORLD", -225, 112, 21, 160);
      oval("#ffffffce", 163, 96, 29);
      oval("#f0c28dbd", 198, 96, 29);
    });

    // sapphire camera array
    tile(1, () => {
      box(blend(0, 512, 902, -489, "#06125d", "#0d55de", "#49edff"));
      type("5G   /   POLAR MOBILE", 48, 72, 30, 413);
      type("Polar X", 37, 304, 150, 458);
      type("The city in focus.", 52, 388, 48, 418, "#c6faff", "normal");
      c.translate(506, 152);
      c.rotate(-0.26);
      box(blend(0, 0, 418, 396, "#e2fbff", "#0087d9", "#0b1d6b", "#043aa0"), 0, 0, 530, 840, 96);
      box(blend(0, 418, 493, -280, "#0e3dac", "#53dcff", "#063b92"), 7, 8, 516, 816, 89);
      box(blend(0, 350, 354, -300, "#08143c", "#309cdb", "#193269"), 29, 29, 352, 352, 79);
      for (const [x, y] of [
        [125, 126],
        [125, 286],
        [282, 205],
      ]) {
        oval(blend(x - 65, y - 38, 126, 93, ...silver), x, y, 80);
        oval("#061030", x, y, 73);
        oval(blend(x - 49, y, 111, 57, "#375997", "#0d0e2c", "#061229", "#5681ae"), x, y, 62);
        oval(glow(x + 7, y, 50, "#020311", "#111e42", "#4966aa", "#010311"), x, y, 52);
        oval("#030516", x, y, 30);
        oval("#87fbffae", x - 11, y - 16, 11, 6);
        oval("#7c3df5b0", x + 16, y + 23, 9, 5);
      }
      oval("#0b264c", 284, 85, 35);
      oval("#fff4e1", 284, 85, 29);
      oval("#041330", 285, 319, 23);
    });

    tile(2, () => {
      box(blend(0, 0, 823, 408, "#ffe74c", "#ff9d14", "#f03246"));
      oval(blend(670, -92, 281, 594, "#151320", "#373038", "#050509", "#494050", "#090714"), 860, 232, 331);
      for (let r = 144; r < 325; r += 4) {
        c.beginPath();
        c.arc(860, 232, r, 0, tau);
        c.lineWidth = 1;
        c.strokeStyle = "#c6ae981d";
        c.stroke();
      }
      oval("#ff4d34", 860, 232, 132);
      oval(ink, 860, 232, 13);
      c.textAlign = "center";
      type("LIVE", 860, 197, 63, 177, "#ffea64", "italic 900", "Arial Black, Arial");
      type("T O R O N T O", 860, 294, 21, 176, "#ffe16f");
      c.textAlign = "left";
      type("ONE NIGHT    /    ONTARIO PLACE", 40, 65, 28, 418, ink);
      type("AFTER", 17, 237, 187, 450, ink, "italic 900", "Arial Black, Arial");
      type("HOURS", 8, 389, 187, 481, ink, "italic 900", "Arial Black, Arial");
      type("A U G    1 6      +      S P E C I A L   G U E S T S", 42, 464, 27, 449, ink);
    });

    // backlit planet, corona and film credits
    tile(3, () => {
      box(blend(0, 0, 0, 512, "#020316", "#192f5f", "#140f22"));
      for (let j = 0; j < 460; j++) box("#ffffff90", random() * 1024, random() * 512, 1 + random() * 2, 1);
      box(glow(690, 290, 360, "#fffadf", "#ec8f5199", "#4276ae55", "#04093800"));
      oval(
        gradient(c.createRadialGradient(495, 1325, 890, 495, 1325, 1160), [
          "#030419",
          "#070e25",
          "#112443",
          "#457bb8",
          "#fff5ca",
        ]),
        495,
        1325,
        1157,
      );
      box(glow(701, 190, 156, "#fffef2", "#ffcb764b", "#ffa85b00"));
      box(blend(411, 0, 544, 0, "#ffe89e00", "#ffffed", "#ffad5900"), 411, 189, 544, 2);
      c.textAlign = "center";
      type("A    N O R T H    S H O R E    P I C T U R E", 512, 62, 22, 680);
      type("O R B I T", 512, 394, 162, 795, "#f1f3ff", "normal", "Georgia");
      type("O N L Y   I N   C I N E M A S       /       1 0 . 2 4", 512, 457, 25, 662, "#ffe5c2");
    });

    tile(4, () => {
      box(blend(0, 512, 1024, -410, "#b49070", "#fff6df", "#d1ad86"));
      c.textAlign = "center";
      type("R O S E D A L E", 262, 235, 63, 411, ink, "normal", "Georgia");
      type("M E C H A N I C A L    /    N º  0 7", 262, 315, 22, 411, ink);
      c.translate(798, 261);
      c.rotate(0.28);
      box("#3c1a0b", -154, -488, 308, 976);
      for (let i = -420; i < 421; i += 44) box(blend(-153, 0, 306, 0, ...gold), -153, i, 306, 40, 8);
      oval(blend(-243, -155, 461, 290, ...gold), 0, 0, 300);
      oval(blend(-201, 215, 405, -429, ...gold), 0, 0, 279);
      oval(glow(-87, -78, 332, "#1b7168", "#073436", "#011a20"), 0, 0, 261);
      for (let i = 0; i < 60; i++) {
        c.rotate(tau / 60);
        box("#f6cd8f", -1, -253, 2, 9);
        if (i % 5 === 0) box(blend(-8, 0, 16, 0, ...gold), -8, -237, 16, 40);
      }
      type("ROSEDALE", 0, -91, 26, 161, "#ffe8bb", "normal", "Georgia");
      for (const [angle, length] of [
        [-1, 148],
        [1.08, 217],
        [2.74, 239],
      ]) {
        c.save();
        c.rotate(angle);
        const w = length === 239 ? 3 : 14;
        box(blend(-w / 2, 0, w, 0, ...gold), -w / 2, -length, w, length + 34);
        c.restore();
      }
      oval("#ffd383", 0, 0, 13);
    });

    tile(5, () => {
      box(blend(0, 0, 980, 0, "#351276", "#7924e1", "#cc53f3"));
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        c.moveTo(380 + i * 60, 512);
        c.lineTo(741 + i * 56, 0);
        c.lineTo(789 + i * 56, 0);
        c.fillStyle = "#f29cff";
        c.fill();
      }
      c.save();
      c.translate(805, 246);
      c.rotate(-0.43);
      oval(glow(-146, -131, 457, "#ffdc69", "#ff6b17", "#c32309", "#401135"), 0, 0, 259);
      c.clip();
      c.strokeStyle = "#200e18";
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(-260, 0);
      c.lineTo(260, 0);
      c.moveTo(0, -260);
      c.lineTo(0, 260);
      c.stroke();
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.ellipse(0, sign * 256, 249, 152, 0, 0, tau);
        c.stroke();
      }
      for (let i = 0; i < 1500; i++) box("#5e17254f", random() * 518 - 259, random() * 518 - 259, 2, 2);
      c.restore();
      type("T O R O N T O     /     3 × 3", 42, 76, 34, 388, "#ffed5d");
      type("RUN", 24, 257, 215, 431, "#fff", "italic 900", "Arial Black, Arial");
      type("THE SIX", 18, 411, 175, 476, "#ffed5d", "italic 900", "Arial Black, Arial");
      type("SUMMER   BASKETBALL   SERIES", 44, 473, 25, 435);
    });

    tile(6, () => {
      box("#ff6896");
      for (let i = 0; i < 3; i++) {
        c.save();
        c.translate(762, 256);
        c.rotate(i * 1.1);
        for (let j = 0; j < 12; j++) {
          c.rotate(tau / 12);
          oval(["#feea62", "#d41e52", "#2c1242"][i], 0, -151 + i * 48, 59 - i * 17, 143 - i * 48);
        }
        c.restore();
      }
      oval("#ffb445", 762, 256, 35);
      type("Toronto", 43, 125, 105, 427, ink, "italic bold", "Georgia");
      type("Jazz", 32, 336, 281, 447, ink, "bold", "Georgia");
      type("Festival", 45, 429, 115, 423, ink, "italic bold", "Georgia");
      type("Y O R K V I L L E      /      J U N E    2 1  -  3 0", 56, 481, 21, 403, ink);
    });

    tile(7, () => {
      box(blend(0, 0, 809, 483, "#00492f", "#007b47", "#b6ed22"));
      for (let i = 0; i < 57; i++) {
        const x = 493 + random() * 555,
          y = random() * 512,
          r = 3 + random() * 32;
        oval(glow(x - r * 0.3, y - r * 0.3, r * 1.5, "#fff1", "#16441f46", "#caff9c93"), x, y, r);
        oval("#fff9", x - r * 0.41, y - r * 0.52, r * 0.23, r * 0.12);
      }
      type("NATURAL    /    SPARKLING", 59, 94, 33, 400, "#deff81");
      type("ZEST", 27, 312, 220, 494, "#eeff57", "italic 900", "Arial Black, Arial");
      type("LIME   +   MINT", 61, 414, 47, 417);
      c.translate(742, 253);
      c.rotate(0.26);
      box(blend(-121, 0, 242, 0, ...silver), -124, -226, 248, 452, 39);
      box(
        blend(-126, 0, 252, 0, "#04511f", "#83d91d", "#cdff58", "#82d817", "#267f10", "#043c1e"),
        -126,
        -208,
        252,
        416,
        21,
      );
      for (const y of [-225, 221]) box(blend(-106, 0, 213, 0, ...silver), -106, y, 212, 9, 4);
      c.textAlign = "center";
      oval("#effb9b", 0, 86, 86);
      oval("#61b70d", 0, 86, 76);
      for (let i = 0; i < 9; i++) {
        c.save();
        c.translate(0, 86);
        c.rotate((i * tau) / 9);
        c.beginPath();
        c.moveTo(0, 4);
        c.arc(0, 0, 71, 1.28, 1.86);
        c.fillStyle = "#d8ff60";
        c.fill();
        c.restore();
      }
      type("ZEST", -5, -24, 112, 222, "#003a24", "italic 900", "Arial Black, Arial");
      type("L I M E", 0, 194, 19, 171, "#013c29");
      for (let i = 0; i < 80; i++) {
        const x = random() * 224 - 112,
          y = random() * 388 - 194,
          r = 1.3 + random() * 5;
        oval("#0352113b", x, y, r);
        oval("#ffffff9c", x - r / 4, y - r / 3, r * 0.49);
      }
    });
    // subtle scan lines tie the campaigns to the led panels.
    for (let y = 0; y < 2048; y += 4) box("#0000001b", 0, y, 2048, 1);
  });
}
