// one atlas for the clinton street lightbox, valance, shop glass and projecting sign.
// the rectangles match scene/bitondos.py. all lettering and reflections are drawn here.
export function bitondosMaterials(canvasMap, randomStream) {
  const rand = randomStream(804689038);
  const brick = canvasMap(512, 512, (c) => {
    c.fillStyle = "#a9967d";
    c.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 32; row++) {
      for (let x = -(row % 2) * 16; x < 512; x += 32) {
        c.fillStyle = "hsl(34 31% " + (67 + rand() * 9) + "%)";
        c.fillRect(x, row * 16, 31, 15);
        c.fillStyle = "#fff8ce50";
        c.fillRect(x, row * 16, 31, 1);
      }
    }
  });
  const map = canvasMap(1536, 768, (c) => {
    function box(color, x, y, w, h) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function label(text, x, y, font, ink, w, outline) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = font;
      if (outline) {
        c.lineWidth = 5;
        c.strokeStyle = outline;
        c.strokeText(text, x, y, w);
      }
      c.fillStyle = ink;
      c.fillText(text, x, y, w);
    }
    function pie(x, y, r) {
      for (const [size, color] of [[1, "#c58447"], [0.88, "#ab3522"], [0.81, "#f9c065"]]) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y, r * size, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = 0; i < 8; i++) {
        c.fillStyle = "#a53020";
        c.beginPath();
        c.arc(x + Math.cos(i * 2.4) * r * 0.6, y + Math.sin(i * 2.4) * r * 0.6, r * 0.13, 0, Math.PI * 2);
        c.fill();
      }
    }
    const red = "#b31617", cream = "#fff5db", green = "#08623e";
    box("#ede8d9", 0, 0, 1536, 160);
    label("BITONDO’S PIZZERIA", 768, 65, "900 111px Georgia", red, 1320, red);
    label("S N A C K   B A R    A N D    S A N D W I C H E S    •    5 3 3 - 4 1 0 1", 768, 131, "bold 30px Arial", green, 1080);
    for (const x of [61, 1475]) pie(x, 78, 44);
    box("#151518", 0, 160, 1536, 64);
    label("BITONDO’S", 768, 195, "bold 54px Georgia", cream, 440);
    box("#991a16", 1280, 224, 256, 192);
    box(cream, 1285, 229, 246, 182);
    box(green, 1290, 234, 236, 172);
    label("BITONDO’S", 1408, 280, "bold 42px Georgia", cream, 211);
    label("PIZZA", 1408, 354, "900 74px Georgia", cream, 215);

    c.translate(0, 224);
    box("#251a17", 0, 0, 1280, 544);
    // the counter, overhead fluorescent strips, ovens and stack of pizza boxes
    box("#997858", 0, 0, 1280, 107);
    for (const x of [136, 503, 866]) {
      box("#42362b", x, 60, 225, 20);
      box("#fff5ce", x, 72, 225, 11);
    }
    box("#58422f", 0, 116, 1280, 18);
    for (let i = 0; i < 4; i++) {
      box("#8b8073", 539, 176 + i * 51, 230, 48);
      box("#26211f", 549, 182 + i * 51, 181, 27);
      box("#ff9962", 553, 207 + i * 51, 169, 2);
    }
    for (let i = 0; i < 11; i++) {
      const x = 1030 + 5 * rand();
      box("#ddc6a1", x, 202 + i * 13, 174, 12);
      box("#972920", x + 10, 206 + i * 13, 91, 3);
    }
    box("#6b3924", 0, 335, 1280, 66);
    box("#ffce97", 0, 328, 1280, 8);
    for (let x = 0; x < 520; x += 136) {
      box("#171315", x + 42, 378, 7, 54);
      box("#c54523", x, 359, 92, 21);
    }
    box("#101114", 557, 401, 166, 143);
    for (let y = 330; y < 429; y += 24)
      for (let x = 728; x < 1280; x += 32) box("#d7dcdf", x, y, 31, 23);
    const glass = c.createLinearGradient(0, 0, 0, 435);
    glass.addColorStop(0, "#08101bea");
    glass.addColorStop(0.28, "#778a9888");
    glass.addColorStop(0.67, "#16243463");
    glass.addColorStop(1, "#17202f9c");
    box(glass, 0, 0, 1280, 435);
    for (let x = 0; x < 1280; x += 139) {
      const y = 88 + rand() * 120;
      box("#161e2644", x, y, 138, 375 - y);
      for (let j = 0; j < 4; j++) box("#a6bfce27", x + 31 * j, y + 21, 19, 38);
    }
    // hand-painted window lettering
    for (const [x, top, bottom] of [[110, "TAKE OUT", "PIZZA"], [441, "HOT", "SLICES"], [822, "ITALIAN", "PIZZA"]]) {
      label(top, x, 188, "italic bold 30px Georgia", "#ffd374", 161);
      label(bottom, x, 232, "900 44px Georgia", red, 150, "#ffd278");
    }
    label("11", 640, 110, "bold 40px Georgia", cream, 70);
    label("OPEN", 640, 246, "bold 25px Arial", "#ffad79", 111);
    label("BITONDO’S", 1011, 122, "bold 31px Georgia", red, 187, cream);
    pie(1011, 220, 66);
    ["PIZZA", "VEAL", "PANZEROTTI", "MEATBALL"].forEach((word, i) =>
      label(word, 1181, 174 + 31 * i, "bold 20px Arial", "#ffdc8a", 145),
    );
  });
  return {
    clintonBlue: { color: 0x154597 },
    clintonBrick: { map: brick },
    bitondos: { map, emissiveMap: map, emissive: 0xfff1db, emissiveIntensity: 0.36, roughness: 0.43 },
  };
}
