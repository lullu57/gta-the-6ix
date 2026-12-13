// a cedar medallion for the touring jet's tail and fuselage.
export function cedar(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = "#f8fafc";
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.fill();
  c.clip();
  c.fillStyle = "#b52137";
  c.fillRect(-1, -1, 2, 0.31);
  c.fillRect(-1, 0.69, 2, 0.31);
  c.fillStyle = "#13604a";
  c.beginPath();
  for (const [i, w] of [0.28, 0.48, 0.68, 0.83].entries()) {
    const y = -0.64 + 0.22 * i;
    c.moveTo(0, y);
    c.lineTo(w, y + 0.315);
    c.quadraticCurveTo(0, y + 0.24, -w, y + 0.315);
    c.closePath();
  }
  c.fill();
  c.fillRect(-0.085, 0.21, 0.17, 0.38);
  c.restore();
}
