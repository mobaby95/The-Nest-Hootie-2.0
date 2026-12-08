const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const { AttachmentBuilder } = require("discord.js");
const fs = require("fs");
const path = require("path");
const { findCreatureAsset } = require("./cardRenderer");

const ROBOTO_REGULAR = path.join(
  __dirname,
  "node_modules",
  "@fontsource",
  "roboto",
  "files",
  "roboto-latin-400-normal.woff2"
);
const ROBOTO_BOLD = path.join(
  __dirname,
  "node_modules",
  "@fontsource",
  "roboto",
  "files",
  "roboto-latin-700-normal.woff2"
);

let BINDER_FONT = "sans-serif";
if (fs.existsSync(ROBOTO_REGULAR)) {
  GlobalFonts.registerFromPath(ROBOTO_REGULAR, "Roboto");
  if (fs.existsSync(ROBOTO_BOLD)) {
    GlobalFonts.registerFromPath(ROBOTO_BOLD, "Roboto");
  }
  BINDER_FONT = "Roboto";
}

const RARITY_PALETTE = {
  Common: { border: "#8C857B", bg: "#2B2825", text: "#D6D1C9" },
  Uncommon: { border: "#4A8B7C", bg: "#1D3530", text: "#9AE6D4" },
  Rare: { border: "#B84A4A", bg: "#3B1B1B", text: "#FEB2B2" },
  "Ultra Rare": { border: "#8B6BB8", bg: "#2B203B", text: "#D6BCFA" },
  Legendary: { border: "#C99E44", bg: "#382B14", text: "#FAF089" },
  Mythic: { border: "#C86D8E", bg: "#3A1C28", text: "#FBB6CE" }
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawLeatherGrain(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(255, 248, 235, 0.018)";
  for (let i = 0; i < 2400; i++) {
    const gx = (i * 73) % width;
    const gy = (i * 137) % height;
    ctx.fillRect(gx, gy, 2, 1);
  }
  ctx.restore();
}

async function renderCreatureBinder({
  user,
  catalog = [],
  ownedMap = new Map(),
  detailMap = null,
  pageIndex = 0,
  totalPages = 1,
  totalSpecies = 16,
  discoveredCount = 0,
  shinyTotal = 0,
  companionId = null
}) {
  const width = 920;
  const height = 1160;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const coverGrad = ctx.createRadialGradient(width * 0.55, height * 0.4, 80, width * 0.5, height * 0.5, 760);
  coverGrad.addColorStop(0, "#241D1B");
  coverGrad.addColorStop(0.65, "#191413");
  coverGrad.addColorStop(1, "#110D0C");
  roundRect(ctx, 0, 0, width, height, 30);
  ctx.fillStyle = coverGrad;
  ctx.fill();

  drawLeatherGrain(ctx, width, height);

  roundRect(ctx, 10, 10, width - 20, height - 20, 24);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.45)";
  ctx.stroke();

  ctx.save();
  roundRect(ctx, 18, 18, width - 36, height - 36, 20);
  ctx.strokeStyle = "rgba(214, 184, 122, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#0D0A09";
  ctx.fillRect(28, 32, 36, height - 64);

  const ringYs = [245, 580, 915];
  for (const ry of ringYs) {
    roundRect(ctx, 18, ry - 10, 52, 26, 12);
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fill();

    const brassGrad = ctx.createLinearGradient(16, ry - 14, 66, ry + 14);
    brassGrad.addColorStop(0, "#7C5E26");
    brassGrad.addColorStop(0.45, "#E6C77A");
    brassGrad.addColorStop(0.75, "#B58E3E");
    brassGrad.addColorStop(1, "#5E4518");
    roundRect(ctx, 16, ry - 13, 50, 24, 11);
    ctx.fillStyle = brassGrad;
    ctx.fill();
  }

  const pageX = 82;
  const pageW = width - 114;

  roundRect(ctx, pageX, 30, pageW, 92, 16);
  ctx.fillStyle = "#1E1816";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.4)";
  ctx.stroke();

  ctx.fillStyle = "#F5EFE6";
  ctx.font = `bold 24px ${BINDER_FONT}`;
  ctx.fillText(`${user.username.toUpperCase()}  •  THE HOLLOW ARCHIVE`, pageX + 26, 67);

  ctx.fillStyle = "#C5B9A5";
  ctx.font = `15px ${BINDER_FONT}`;
  ctx.fillText(
    `Cataloged: ${discoveredCount} of ${totalSpecies}   |   Prismatic Foils: ${shinyTotal}   |   Sheet ${pageIndex + 1} / ${totalPages}`,
    pageX + 26,
    98
  );

  const sheetY = 140;
  const sheetH = height - 172;
  roundRect(ctx, pageX, sheetY, pageW, sheetH, 18);
  ctx.fillStyle = "rgba(255, 248, 238, 0.025)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.22)";
  ctx.stroke();

  const cols = 3;
  const rows = 3;
  const padX = 22;
  const padY = 20;
  const gapX = 20;
  const gapY = 18;
  const slotW = Math.floor((pageW - padX * 2 - gapX * (cols - 1)) / cols);
  const slotH = Math.floor((sheetH - padY * 2 - gapY * (rows - 1)) / rows);

  for (let i = 0; i < 9; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const sx = pageX + padX + col * (slotW + gapX);
    const sy = sheetY + padY + row * (slotH + gapY);

    roundRect(ctx, sx, sy, slotW, slotH, 14);
    ctx.fillStyle = "#120E0D";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 244, 224, 0.10)";
    ctx.stroke();

    const creature = catalog[i];
    if (!creature) {
      ctx.fillStyle = "rgba(197, 185, 165, 0.16)";
      ctx.font = `13px ${BINDER_FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("ARCHIVAL SLEEVE", sx + slotW / 2, sy + slotH / 2);
      ctx.textAlign = "left";
      continue;
    }

    const detail = detailMap?.get(creature.creature_id);
    const count = detail ? detail.count : (ownedMap.get(creature.creature_id) || 0);
    const shinyCount = detail ? detail.shiny_count : 0;
    const isOwned = count > 0;
    const hasShiny = shinyCount > 0;
    const dexNum = `NO. ${String(pageIndex * 9 + i + 1).padStart(2, "0")}`;

    if (!isOwned) {
      ctx.fillStyle = "rgba(197, 155, 72, 0.35)";
      ctx.font = `bold 13px ${BINDER_FONT}`;
      ctx.fillText(dexNum, sx + 16, sy + 28);

      ctx.strokeStyle = "rgba(255, 248, 235, 0.08)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx + slotW / 2, sy + slotH / 2 - 4, 28, 0, Math.PI * 2);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(197, 185, 165, 0.35)";
      ctx.font = `12px ${BINDER_FONT}`;
      ctx.fillText(creature.rarity.toUpperCase(), sx + slotW / 2, sy + slotH - 22);
      ctx.textAlign = "left";
      continue;
    }

    const inset = 9;
    const cx = sx + inset;
    const cy = sy + inset;
    const cw = slotW - inset * 2;
    const ch = slotH - inset * 2;

    const palette = RARITY_PALETTE[creature.rarity] || RARITY_PALETTE.Common;

    roundRect(ctx, cx, cy, cw, ch, 12);
    if (hasShiny) {
      const foilGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
      foilGrad.addColorStop(0, "#E6C77A");
      foilGrad.addColorStop(0.5, "#E8A5B8");
      foilGrad.addColorStop(1, "#9AE6D4");
      ctx.fillStyle = foilGrad;
    } else {
      ctx.fillStyle = palette.border;
    }
    ctx.fill();

    roundRect(ctx, cx + 4, cy + 4, cw - 8, ch - 8, 9);
    ctx.fillStyle = "#191514";
    ctx.fill();

    ctx.fillStyle = hasShiny ? "#FAF089" : "#F5EFE6";
    ctx.font = `bold 15px ${BINDER_FONT}`;
    ctx.fillText(`${hasShiny ? "✦ " : ""}${creature.creature_name}`, cx + 12, cy + 25);

    const countLabel = `×${count}`;
    ctx.font = `bold 12px ${BINDER_FONT}`;
    const pillW = Math.max(30, ctx.measureText(countLabel).width + 14);
    roundRect(ctx, cx + cw - pillW - 10, cy + 10, pillW, 20, 10);
    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.fillStyle = "#F5EFE6";
    ctx.textAlign = "center";
    ctx.fillText(countLabel, cx + cw - pillW / 2 - 10, cy + 24);
    ctx.textAlign = "left";

    const artX = cx + 10;
    const artY = cy + 34;
    const artW = cw - 20;
    const artH = ch - 76;

    ctx.save();
    roundRect(ctx, artX, artY, artW, artH, 8);
    ctx.clip();

    const assetPath = findCreatureAsset(creature.creature_id);
    if (assetPath) {
      const img = await loadImage(assetPath);
      const scale = Math.max(artW / img.width, artH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(
        img,
        artX + (artW - drawW) / 2,
        artY + (artH - drawH) / 2,
        drawW,
        drawH
      );
    } else {
      ctx.fillStyle = "#241E1C";
      ctx.fillRect(artX, artY, artW, artH);
    }

    const glare = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH);
    glare.addColorStop(0, "rgba(255, 250, 240, 0.14)");
    glare.addColorStop(0.45, "rgba(255, 250, 240, 0.0)");
    glare.addColorStop(1, hasShiny ? "rgba(230, 199, 122, 0.20)" : "rgba(255, 250, 240, 0.04)");
    ctx.fillStyle = glare;
    ctx.fillRect(artX, artY, artW, artH);
    ctx.restore();

    ctx.fillStyle = palette.text;
    ctx.font = `bold 11px ${BINDER_FONT}`;
    const companionTag = companionId === creature.creature_id ? "  •  COMPANION" : "";
    ctx.fillText(`${dexNum}  •  ${creature.rarity.toUpperCase()}${companionTag}`, cx + 12, cy + ch - 15);
  }

  return {
    attachment: new AttachmentBuilder(canvas.toBuffer("image/png"), { name: "hollow-binder-page.png" }),
    fileName: "hollow-binder-page.png"
  };
}

module.exports = { renderCreatureBinder };
