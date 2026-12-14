const identities = [
  ["University of Toronto", "UNIVERSITY COLLEGE", "#10294b", "#eedbb4"],
  ["Toronto Metropolitan University", "STUDENT LEARNING CENTRE", "#0046a5", "#ffda13"],
  ["Kerr Hall", "TORONTO METROPOLITAN UNIVERSITY", "#004698", "#ffda13"],
  ["Allan Gardens", "PALM HOUSE", "#164846", "#dcd997"],
  ["Berczy Park", "TORONTO", "#174838", "#aedeb3"],
  ["Harbourfront Centre", "QUEENS QUAY WEST", "#052848", "#40d1ef"],
  ["HTO Park", "TORONTO WATERFRONT", "#10344e", "#ffcf24"],
];

function plaques(ctx, w, h) {
  for (const [i, [name, line, bg, accent]] of identities.entries()) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h / 8);
    ctx.fillStyle = accent;
    ctx.fillRect(18, 18, 14, 156);
    ctx.textAlign = "center";
    ctx.font = "bold 35px Arial";
    ctx.fillText(line, 520, 154, 924);
    ctx.fillStyle = "#fcfcf8";
    ctx.font = i === 0 || i === 3 ? "bold 90px Georgia" : "bold 82px Arial";
    ctx.fillText(name, 520, 99, 924);
    ctx.translate(0, h / 8);
  }
}

export function destinationMaterials(canvasMap, randomStream) {
  const random = randomStream(1938);
  const signs = canvasMap(1024, 1536, plaques);
  function glazing(columns, rows, tint, frame, frit = false) {
    const map = canvasMap(columns * 64, rows * 96, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, tint);
      sky.addColorStop(1, "#1b3546");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 96) {
        for (let x = 0; x < w; x += 64) {
          ctx.fillStyle = random() < 0.18 ? "#fceac137" : "#d2faff18";
          ctx.fillRect(x, y, 64, 20 + random() * 76);
          ctx.fillStyle = frame;
          ctx.fillRect(x, y, 3, 96);
          ctx.fillRect(x, y, 64, 4);
          if (!frit) ctx.fillRect(x, y + 28, 64, 2);
        }
      }
      if (!frit) return;
      // overlapping triangles break up the reflected sky on the learning centre.
      for (let y = 0; y < h; y += 48) {
        for (let x = 0; x < w; x += 32) {
          const size = random() > 0.8 ? 3 : 1;
          ctx.fillStyle = random() < 0.45 ? "#f5faff99" : "#d2f4ff38";
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 32 * size, y);
          ctx.lineTo(x + 16 * size, y + (random() < 0.5 ? 48 : -48) * size);
          ctx.fill();
        }
      }
    });
    return { map, roughness: 0.18, metalness: 0.32, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.26 };
  }
  return {
    cityPlaques: { map: signs, emissiveMap: signs, emissive: 0xffffff, emissiveIntensity: 0.4 },
    learningCentre: glazing(16, 7, "#73c5ee", "#7c96a3", true),
    tmuBlue: { color: 0x005de8, roughness: 0.36, emissive: 0x001b57 },
    campusWindows: glazing(3, 1, "#7093a7", "#34342d"),
    palmGlass: glazing(6, 4, "#8ec6b8", "#e6eae4"),
    pond: { color: 0x468692, roughness: 0.15, metalness: 0.54 },
    goldBone: { color: 0xffbd1c, roughness: 0.28, metalness: 0.5, emissive: 0x653300 },
  };
}
