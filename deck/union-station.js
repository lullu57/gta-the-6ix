// the 160 px inscription sits above six fabric panels and a recessed entrance bay.
export function unionStation(canvasMap) {
  return canvasMap(2048, 1024, (c) => {
    function rect(ink, x, y, w, h) {
      c.fillStyle = ink;
      c.fillRect(x, y, w, h);
    }
    function label(text, font, ink, x, y, width) {
      c.fillStyle = ink;
      c.font = font;
      c.textAlign = "center";
      c.fillText(text, x, y, width);
    }
    // leave the limestone visible between the recessed letters.
    for (const offset of [3, 0]) {
      const ink = offset ? "#decfb2" : "#241f1c";
      label("U N I O N    S T A T I O N", "74px Georgia", ink, 1024, 83 + offset, 1050);
      label(
        "T O R O N T O    T E R M I N A L S    R A I L W A Y",
        "25px Georgia",
        ink,
        1024,
        129 + offset,
        960,
      );
      for (const [x, line] of [
        [260, "C A N A D I A N"],
        [1788, "G R A N D   T R U N K"],
      ]) {
        label(line, "32px Georgia", ink, x, 68 + offset, 446);
        label(
          x === 260 ? "P A C I F I C   R A I L W A Y" : "R A I L W A Y",
          "29px Georgia",
          ink,
          x,
          110 + offset,
          444,
        );
      }
    }

    // original poster series, alternating concert and gallery colours under the portico.
    const series = [
      ["#193252", "#6bc8cf", "Sound"],
      ["#932c23", "#ffb97b", "Arts"],
      ["#223139", "#ffc558", "Music"],
      ["#572d61", "#f78e87", "Film"],
      ["#18565c", "#efe7c0", "Jazz"],
      ["#913642", "#ffb85e", "Dance"],
    ];
    series.forEach(([ground, accent, title], i) => {
      c.save();
      c.translate(i * 256, 160);
      c.beginPath();
      c.rect(0, 0, 256, 864);
      c.clip();
      rect(ground, 0, 0, 256, 864);
      label("T O R O N T O", "bold 24px Arial", "#fff7ec", 128, 70, 218);
      label(title, "bold 73px Georgia", "#fff7ec", 128, 154, 222);
      c.strokeStyle = accent;
      c.lineWidth = 6;
      for (let k = 0; k < 25; k++) {
        c.beginPath();
        c.ellipse(128, 410 + 4 * k, 35 + k * 5, 246, i * 0.8 + k / 23, 0, Math.PI * 2);
        c.stroke();
      }
      rect(accent, 0, 755, 256, 109);
      label("Union", "bold 52px Arial", ground, 128, 828, 198);
      const folds = c.createLinearGradient(0, 0, 256, 0);
      for (const t of [0, 0.24, 0.49, 0.72, 1]) {
        folds.addColorStop(t, "#08070639");
        if (t < 1) folds.addColorStop(t + 0.12, "#fff8ee0a");
      }
      rect(folds, 0, 0, 256, 864);
      c.restore();
    });

    rect("#494035", 1536, 160, 512, 864);
    const glass = c.createLinearGradient(0, 170, 0, 1024);
    glass.addColorStop(0, "#101b22");
    glass.addColorStop(0.68, "#604e39");
    glass.addColorStop(0.79, "#ffda90");
    glass.addColorStop(0.81, "#725c3e");
    glass.addColorStop(1, "#262b2c");
    rect(glass, 1558, 178, 468, 846);
    for (let x = 1558; x <= 2026; x += 78) rect("#181612", x, 170, 10, 674);
    for (let y = 185; y < 840; y += 90) rect("#161719", 1558, y, 468, 8);
    for (const x of [1558, 1784, 2012]) rect("#211d1a", x, 815, 16, 209);
    for (const x of [1730, 1842]) rect("#e5bd7a", x, 913, 9, 62);
    rect("#241e17", 1540, 793, 504, 37);
    rect("#fff2bc", 1585, 799, 414, 4);
    rect("#1b1814", 1540, 1004, 504, 20);
  });
}
