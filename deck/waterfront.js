// artwork is generated once for all the toronto docks, vessels and marquees.
function signs(ctx) {
  const names = [
    ["Jack Layton Ferry Terminal", "#183451", "#fffbee"],
    ["CENTRE  ISLAND", "#076278", "#ffffff"],
    ["WARD’S  ISLAND", "#07518c", "#ffffff"],
    ["HANLAN’S  POINT", "#284670", "#ffffff"],
    ["SAM   McBRIDE", "#f5f4ec", "#142838"],
    ["THOMAS   RENNIE", "#f5f4ec", "#142838"],
    ["THE POWER PLANT", "#ce1622", "#ffffff"],
    ["Harbourfront Centre", "#102234", "#ffffff"],
  ];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  names.forEach(([title, background, colour], i) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, i * 128, 1024, 128);
    ctx.fillStyle = colour;
    ctx.font = (i === 0 ? "500 92" : "bold 91") + "px Arial, sans-serif";
    ctx.fillText(title, 512, i * 128 + 67, 968);
  });
}

function ripples(ctx, size) {
  // integer frequencies make the slope field tile seamlessly across the harbour.
  const pixels = ctx.createImageData(size, size);
  const waves = [
    [3, 7, 8],
    [9, 5, 6],
    [12, 21, 8],
    [-5, 29, 8],
    [14, 36, 11],
    [31, 22, 7],
    [27, 61, 9],
  ];
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let x = 0,
        y = 0;
      for (const [a, b, weight] of waves) {
        const phase = ((i * a + j * b) * Math.PI * 2) / size;
        x += weight * Math.sin(phase);
        y += weight * Math.cos(phase);
      }
      const index = (j * size + i) * 4;
      pixels.data[index] = 128 + x;
      pixels.data[index + 1] = 128 + y;
      pixels.data[index + 2] = 250;
      pixels.data[index + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
}

export function waterfrontMaterials(canvasMap, randomStream) {
  const panels = canvasMap(1024, 1024, signs);
  const wave = canvasMap(256, 256, ripples);
  wave.colorSpace = "";
  wave.repeat.set(0.41, 0.29);
  const grains = canvasMap(256, 256, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    const rand = randomStream(4407);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const delta = rand() * 44 - 22;
      pixels.data[i] = 234 + delta;
      pixels.data[i + 1] = 209 + delta;
      pixels.data[i + 2] = 168 + delta;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
  });
  const shadow = canvasMap(128, 128, (ctx) => {
    const shade = ctx.createRadialGradient(64, 64, 4, 64, 64, 63);
    shade.addColorStop(0, "#05151be8");
    shade.addColorStop(0.62, "#05151b99");
    shade.addColorStop(1, "#05151b00");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 128, 128);
  });
  return {
    lake: {
      color: 0x215565,
      normalMap: wave,
      roughness: 0.22,
      metalness: 0.32,
      envMapIntensity: 1.27,
      onBeforeRender() {
        const seconds = performance.now() * 0.001;
        wave.offset.set(seconds * 0.014, seconds * 0.006);
      },
    },
    harbourPanels: {
      map: panels,
      emissiveMap: panels,
      emissive: 0xfff4d3,
      emissiveIntensity: 0.46,
    },
    beach: { map: grains, roughness: 0.98 },
    parasolPink: { color: 0xff78ad, emissive: 0xfa3376, emissiveIntensity: 0.11 },
    parasolYellow: { color: 0xffc12e, emissive: 0xff7605, emissiveIntensity: 0.08 },
    boatShadow: { map: shadow, transparent: true, depthWrite: false },
  };
}
