// draw in a 512 × 256 coordinate space shared by the car and the driver's licence.
export function drawNumberPlate(ctx, { label, serial, background, foreground, accent }) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.letterSpacing = "0px";
  function panel(inset, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(inset, inset, 512 - 2 * inset, 256 - 2 * inset, 22 - inset);
    ctx.fill();
  }
  // an inset lip and recessed bolts frame the large embossed digits.
  ctx.fillStyle = "#10141a";
  ctx.fillRect(0, 0, 512, 256);
  panel(5, background);
  panel(12, accent);
  panel(16, background);
  for (const x of [54, 458]) {
    for (const y of [42, 214]) {
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, 2 * Math.PI);
      ctx.fillStyle = "#121923";
      ctx.fill();
      ctx.fillStyle = "#84909d";
      ctx.fillRect(x - 5, y - 2, 10, 3);
    }
  }
  ctx.fillStyle = accent;
  ctx.fillRect(88, 40, 72, 5);
  ctx.fillRect(352, 40, 72, 5);
  ctx.font = "bold 36px Arial";
  ctx.fillText("THE 6IX", 256, 55);
  ctx.font = "bold 30px Arial";
  ctx.fillText(label.toUpperCase(), 256, 225, 354);
  ctx.font = "bold 164px Arial";
  ctx.fillStyle = "#ffffff75";
  ctx.fillText(serial, 256, 186, 438);
  ctx.fillStyle = "#00000080";
  ctx.fillText(serial, 256, 180, 438);
  ctx.fillStyle = foreground;
  ctx.fillText(serial, 256, 183, 438);
  ctx.restore();
}
