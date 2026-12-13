import { drawNumberPlate } from "/deck/number-plate.js";

const dialog = document.querySelector("#licence");
const canvas = dialog.querySelector("canvas");
const status = dialog.querySelector("#licence-status");
const save = dialog.querySelector("#licence-save");
const share = dialog.querySelector("#licence-share");
const art = document.querySelector(".street-frame img");
const logo = document.querySelector("h1 img");

// draw the preview and the shared file from the same artwork, entirely on-device.
function paint(name, edition, memberSince) {
  const w = canvas.width = 1600;
  const h = canvas.height = 960;
  const ctx = canvas.getContext("2d");
  const cream = "#fff9ed";
  const gold = ["original", "founder"].includes(edition.tier);
  const highlight = gold ? "#ffdb8b" : edition.tier === "early" ? "#e0eaff" : "#96caff";

  function text(value, x, y, size, weight, color, spacing, maxWidth) {
    ctx.font = weight + " " + size + "px Archivo, sans-serif";
    ctx.letterSpacing = spacing + "px";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  }
  function gradient(x, y, stops) {
    const fill = ctx.createLinearGradient(0, 0, x, y);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.fillStyle = "#090e22";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(art, 260, 0, 1340, 754);
  gradient(w, 0, [[0.17,"#090e22"],[0.35,"#090e22ed"],[0.53,"#090e2270"],[0.72,"#090e2200"]]);
  gradient(0, h, [[0.32,"#090e2200"],[0.61,"#090e2245"],[0.79,"#090e22"]]);

  ctx.drawImage(logo, 68, 64, 368, 166);
  text("DRIVER’S LICENCE", 80, 338, 34, 730, highlight, 6, 760);
  const size = Math.min(114, 1410 / name.length);
  ctx.save();
  ctx.shadowColor = "#060a20";
  ctx.shadowBlur = 14;
  text(name, 74, 472, size, 890, cream, -2, 961);
  ctx.restore();
  ctx.save();
  ctx.transform(1, 0, -0.38, 1, 93, 536);
  ctx.fillStyle = "#ff5548";
  for (const x of [0, 31, 62]) ctx.fillRect(x, 0, 21, 41);
  ctx.restore();
  text(edition.label, 197, 577, 55, 780, highlight, -1, 640);

  ctx.fillStyle = "#ffffff45";
  ctx.fillRect(80, 678, 880, 2);
  text("CITY", 80, 752, 27, 710, "#c8cada", 4, 330);
  text("Toronto, ON", 80, 811, 44, 760, cream, -1, 370);
  text("MEMBER SINCE", 500, 752, 27, 710, "#c8cada", 4, 460);
  text(memberSince, 500, 811, 44, 760, cream, -1, 460);
  text("PLAYTHE6IX.COM", 80, 898, 29, 790, highlight, 5, 730);

  ctx.save();
  ctx.translate(1020, 635);
  ctx.beginPath();
  ctx.roundRect(0, 0, 512, 256, 26);
  ctx.clip();
  drawNumberPlate(ctx, edition);
  ctx.restore();
  ctx.strokeStyle = highlight;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(20, 20, w - 40, h - 40, 37);
  ctx.stroke();
}

dialog.querySelector("#licence-close").onclick = () => dialog.close();
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right ||
      event.clientY < r.top || event.clientY > r.bottom) dialog.close();
});

let generation = 0;
dialog.onclose = () => {
  generation++;
  share.onclick = save.onclick = null;
  canvas.width = canvas.height = 0;
  document.querySelector("#licence-open").focus({ preventScroll: true });
};

export async function showLicence(player, edition, memberSince) {
  const current = ++generation;
  const name = player.username ? "@" + player.username : player.name;
  const description = [name, edition.label, "#" + edition.serial, "Toronto, ON", "Member since " + memberSince].join(", ");
  status.textContent = "Preparing your licence…";
  share.hidden = canvas.hidden = save.disabled = true;
  dialog.showModal();
  try {
    await Promise.all([art.decode(), logo.decode(), document.fonts.load("800 48px Archivo")]);
    if (current !== generation) return;
    paint(name, edition, memberSince);
    canvas.setAttribute("aria-label", description);
    canvas.hidden = false;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (current !== generation) return;
    if (!blob) throw Error("could not encode licence");
    const file = new File([blob], "The-6ix-" + edition.serial + ".png", { type: blob.type });
    status.textContent = "Your number stays yours, even if you change your username.";
    save.disabled = false;
    save.onclick = () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    };
    // prepare the file in advance so the native share sheet opens during a tap.
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      share.hidden = false;
      share.onclick = async () => {
        try {
          await navigator.share({ title: "My driver’s licence for The 6ix", files: [file] });
        } catch (e) {
          if (current === generation && e.name !== "AbortError") {
            status.textContent = "Sharing is unavailable. Save the image and share it from your device.";
          }
        }
      };
    } else if (navigator.clipboard?.write && window.ClipboardItem) {
      share.hidden = false;
      share.querySelector("span").textContent = "Copy image";
      share.onclick = async () => {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          if (current === generation) status.textContent = "Licence copied. Paste it into a message or post.";
        } catch {
          if (current === generation) status.textContent = "Couldn’t copy the image. You can still save it.";
        }
      };
    }
  } catch {
    if (current === generation) status.textContent = "Couldn’t prepare your licence. Close it and try again.";
  }
}
