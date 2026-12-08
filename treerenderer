const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { AttachmentBuilder } = require("discord.js");
const fs = require("fs");
const path = require("path");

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

let TREE_FONT = "sans-serif";
if (fs.existsSync(ROBOTO_REGULAR)) {
  GlobalFonts.registerFromPath(ROBOTO_REGULAR, "Roboto");
  if (fs.existsSync(ROBOTO_BOLD)) {
    GlobalFonts.registerFromPath(ROBOTO_BOLD, "Roboto");
  }
  TREE_FONT = "Roboto";
}

const CHRISTMAS_STAGES = [
  { minLevel: 1, name: "Potted Pine Sapling", tiers: 3, pineDark: "#16382B", pineLight: "#255945", scale: 0.56 },
  { minLevel: 3, name: "Candlelit Evergreen", tiers: 4, pineDark: "#143327", pineLight: "#21523F", scale: 0.70 },
  { minLevel: 6, name: "Gilded Ornament Pine", tiers: 4, pineDark: "#122E23", pineLight: "#1E4B3A", scale: 0.82 },
  { minLevel: 10, name: "Conservatory Spruce", tiers: 5, pineDark: "#10291F", pineLight: "#1D4737", scale: 0.92 },
  { minLevel: 15, name: "Grand Starlight Fir", tiers: 6, pineDark: "#0E241B", pineLight: "#225440", scale: 1.0 }
];

const ORNAMENT_PALETTE = ["#C53030", "#D69E2E", "#E2E8F0", "#9B2C2C", "#ECC94B", "#B7791F"];

function getTreeStage(level) {
  let current = CHRISTMAS_STAGES[0];
  for (const stage of CHRISTMAS_STAGES) {
    if (level >= stage.minLevel) current = stage;
  }
  return current;
}

function getChristmasCountdownLabel() {
  const now = new Date();
  const year = now.getFullYear();
  const christmasStart = new Date(Date.UTC(year, 11, 25, 0, 0, 0));
  const christmasEnd = new Date(Date.UTC(year, 11, 26, 8, 0, 0));

  if (now > christmasEnd) return "2026 Holiday Archive";
  if (now >= christmasStart) return "Merry Christmas — Final Day";
  const diffDays = Math.max(1, Math.ceil((christmasStart.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  return `${diffDays} Day${diffDays === 1 ? "" : "s"} Until Christmas`;
}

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

function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius, fillColor) {
  let rot = (Math.PI / 2) * 3;
  let x = cx;
  let y = cy;
  const step = Math.PI / spikes;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    x = cx + Math.cos(rot) * outerRadius;
    y = cy + Math.sin(rot) * outerRadius;
    ctx.lineTo(x, y);
    rot += step;

    x = cx + Math.cos(rot) * innerRadius;
    y = cy + Math.sin(rot) * innerRadius;
    ctx.lineTo(x, y);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerRadius);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.restore();
}

async function renderCommunityTreeCard(treeState, topWaterers = []) {
  const width = 800;
  const height = 480;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const stage = getTreeStage(treeState.level);
  const dropsPerLevel = 10;
  const progressDrops = treeState.water_drops % dropsPerLevel;
  const pct = progressDrops / dropsPerLevel;
  const countdownText = getChristmasCountdownLabel();

  const roomGrad = ctx.createLinearGradient(0, 0, width, height);
  roomGrad.addColorStop(0, "#1A1514");
  roomGrad.addColorStop(1, "#120E0D");
  roundRect(ctx, 0, 0, width, height, 26);
  ctx.fillStyle = roomGrad;
  ctx.fill();

  roundRect(ctx, 10, 10, width - 20, height - 20, 20);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.55)";
  ctx.stroke();

  const winX = 36;
  const winY = 28;
  const winW = 356;
  const winH = 408;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + 130);
  ctx.quadraticCurveTo(winX, winY, winX + winW / 2, winY);
  ctx.quadraticCurveTo(winX + winW, winY, winX + winW, winY + 130);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.clip();

  const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
  skyGrad.addColorStop(0, "#101929");
  skyGrad.addColorStop(0.65, "#1B2940");
  skyGrad.addColorStop(1, "#24344D");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX, winY, winW, winH);

  const snow = [
    [70, 85, 2], [120, 140, 2.5], [180, 62, 2], [250, 95, 2.5], [310, 150, 2],
    [90, 230, 2], [330, 260, 2.5], [140, 310, 2], [290, 320, 2], [210, 110, 1.8]
  ];
  ctx.fillStyle = "rgba(247, 250, 252, 0.72)";
  for (const [sx, sy, sr] of snow) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(18, 14, 13, 0.75)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(winX + winW / 2, winY);
  ctx.lineTo(winX + winW / 2, winY + winH);
  ctx.moveTo(winX, winY + 155);
  ctx.lineTo(winX + winW, winY + 155);
  ctx.moveTo(winX, winY + 295);
  ctx.lineTo(winX + winW, winY + 295);
  ctx.stroke();

  const cx = winX + winW / 2;
  const baseY = 398;
  const hearthGlow = ctx.createRadialGradient(cx, baseY - 90, 15, cx, baseY - 90, 210);
  hearthGlow.addColorStop(0, "rgba(246, 173, 85, 0.26)");
  hearthGlow.addColorStop(1, "rgba(246, 173, 85, 0)");
  ctx.fillStyle = hearthGlow;
  ctx.fillRect(winX, winY, winW, winH);

  ctx.fillStyle = "#261B16";
  ctx.fillRect(winX, baseY - 6, winW, 44);
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + 130);
  ctx.quadraticCurveTo(winX, winY, winX + winW / 2, winY);
  ctx.quadraticCurveTo(winX + winW, winY, winX + winW, winY + 130);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.45)";
  ctx.stroke();

  const s = stage.scale;
  const trunkW = 34 * s;
  const trunkH = 42 * s;
  ctx.fillStyle = "#4A2E1B";
  roundRect(ctx, cx - trunkW / 2, baseY - trunkH + 4, trunkW, trunkH, 5);
  ctx.fill();

  const totalHeight = 250 * s;
  const treeBottomY = baseY - trunkH + 10;
  const treeTopY = treeBottomY - totalHeight;
  const tiers = stage.tiers;

  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const tierBottomY = treeBottomY - t * (totalHeight * 0.72);
    const tierTopY = tierBottomY - (totalHeight / tiers) * 1.45;
    const halfWidth = (126 * s) * (1 - t * 0.62);

    const pineGrad = ctx.createLinearGradient(cx - halfWidth, tierTopY, cx + halfWidth, tierBottomY);
    pineGrad.addColorStop(0, stage.pineLight);
    pineGrad.addColorStop(1, stage.pineDark);

    ctx.beginPath();
    ctx.moveTo(cx, tierTopY);
    ctx.lineTo(cx - halfWidth, tierBottomY);
    ctx.quadraticCurveTo(cx, tierBottomY + 12 * s, cx + halfWidth, tierBottomY);
    ctx.closePath();
    ctx.fillStyle = pineGrad;
    ctx.fill();
  }

  const ornamentCount = Math.min(24, Math.max(5, treeState.water_drops + 4));
  for (let i = 0; i < ornamentCount; i++) {
    const progress = (i + 0.5) / ornamentCount;
    const oy = treeTopY + 26 * s + progress * (totalHeight - 36 * s);
    const maxSpread = (102 * s) * progress;
    const ox = cx + Math.sin(i * 2.35) * maxSpread;

    ctx.fillStyle = "rgba(250, 240, 137, 0.28)";
    ctx.beginPath();
    ctx.arc(ox, oy, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ORNAMENT_PALETTE[i % ORNAMENT_PALETTE.length];
    ctx.beginPath();
    ctx.arc(ox, oy, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(ox - 1.5, oy - 1.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const starY = treeTopY - 6;
  const starGlow = ctx.createRadialGradient(cx, starY, 2, cx, starY, 38 * s + 12);
  starGlow.addColorStop(0, "rgba(230, 199, 122, 0.90)");
  starGlow.addColorStop(1, "rgba(230, 199, 122, 0)");
  ctx.fillStyle = starGlow;
  ctx.beginPath();
  ctx.arc(cx, starY, 38 * s + 12, 0, Math.PI * 2);
  ctx.fill();

  drawStar(ctx, cx, starY, 5, 16 * s + 5, 7 * s + 2, "#E6C77A");

  if (treeState.level >= 2) {
    roundRect(ctx, cx - 54 * s, baseY - 22, 26, 20, 4);
    ctx.fillStyle = "#9B2C2C";
    ctx.fill();
    ctx.fillStyle = "#E6C77A";
    ctx.fillRect(cx - 54 * s + 11, baseY - 22, 4, 20);
  }
  if (treeState.level >= 4) {
    roundRect(ctx, cx + 28 * s, baseY - 20, 24, 18, 4);
    ctx.fillStyle = "#2C5282";
    ctx.fill();
    ctx.fillStyle = "#F5EFE6";
    ctx.fillRect(cx + 28 * s + 10, baseY - 20, 4, 18);
  }

  const panelX = 422;
  const panelW = 342;

  ctx.fillStyle = "#F5EFE6";
  ctx.font = `bold 23px ${TREE_FONT}`;
  ctx.fillText(treeState.tree_name, panelX, 62);

  ctx.fillStyle = "#E6C77A";
  ctx.font = `bold 13px ${TREE_FONT}`;
  ctx.fillText(stage.name.toUpperCase(), panelX, 88);

  ctx.fillStyle = "#9AE6B4";
  ctx.font = `bold 13px ${TREE_FONT}`;
  ctx.fillText(countdownText, panelX, 110);

  roundRect(ctx, panelX, 126, panelW, 82, 14);
  ctx.fillStyle = "#1E1816";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.30)";
  ctx.stroke();

  ctx.fillStyle = "#F5EFE6";
  ctx.font = `bold 17px ${TREE_FONT}`;
  ctx.fillText(`Level ${treeState.level}`, panelX + 20, 156);
  ctx.fillText(`${treeState.water_drops} Water Drops`, panelX + 165, 156);

  const barX = panelX + 20;
  const barY = 172;
  const barW = panelW - 40;
  const barH = 12;
  roundRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = "#2D2522";
  ctx.fill();

  if (pct > 0) {
    roundRect(ctx, barX, barY, Math.max(12, barW * pct), barH, 6);
    ctx.fillStyle = "#C59B48";
    ctx.fill();
  }

  ctx.fillStyle = "#C5B9A5";
  ctx.font = `12px ${TREE_FONT}`;
  ctx.fillText(`${progressDrops} / ${dropsPerLevel} drops to Level ${treeState.level + 1}`, panelX + 20, 226);

  roundRect(ctx, panelX, 244, panelW, 192, 14);
  ctx.fillStyle = "#1E1816";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(197, 155, 72, 0.30)";
  ctx.stroke();

  ctx.fillStyle = "#E6C77A";
  ctx.font = `bold 14px ${TREE_FONT}`;
  ctx.fillText("TOP TREE CARETAKERS", panelX + 20, 274);

  ctx.fillStyle = "#F5EFE6";
  ctx.font = `14px ${TREE_FONT}`;
  if (!topWaterers.length) {
    ctx.fillStyle = "#A09585";
    ctx.fillText("Answer today's prompt to add the first drop.", panelX + 20, 306);
  } else {
    topWaterers.slice(0, 5).forEach((w, idx) => {
      ctx.fillText(`${idx + 1}.  ${w.username}  —  ${w.drops} drop${w.drops === 1 ? "" : "s"}`, panelX + 20, 304 + idx * 26);
    });
  }

  return {
    attachment: new AttachmentBuilder(canvas.toBuffer("image/png"), { name: "hollow-christmas-tree.png" }),
    fileName: "hollow-christmas-tree.png",
    stage
  };
}

module.exports = { renderCommunityTreeCard };
