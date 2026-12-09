const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { AttachmentBuilder } = require("discord.js");
const fs = require("fs");
const path = require("path");

// Register bundled Roboto fonts if present on Railway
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

let UI_FONT = "sans-serif";
if (fs.existsSync(ROBOTO_REGULAR)) {
  GlobalFonts.registerFromPath(ROBOTO_REGULAR, "Roboto");
  if (fs.existsSync(ROBOTO_BOLD)) {
    GlobalFonts.registerFromPath(ROBOTO_BOLD, "Roboto");
  }
  UI_FONT = "Roboto, sans-serif";
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// Convert fancy Unicode serif/script/fraktur/monospace display names into clean readable text
// and strip emojis/unsupported glyphs so Linux canvas never renders tofu boxes
function sanitizeCanvasName(rawName, fallbackUsername) {
  const tryClean = str => {
    if (!str) return "";
    // NFKD converts Mathematical Bold/Italic/Script/Fraktur/Fullwidth characters to standard ASCII letters
    const normalized = str.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    // Keep standard Latin letters, numbers, spaces, and common punctuation
    const asciiSafe = normalized
      .replace(/[^\x20-\x7E\u00C0-\u00FF]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return asciiSafe;
  };

  const cleanedDisplay = tryClean(rawName);
  if (cleanedDisplay.length >= 2) return cleanedDisplay;

  const cleanedUser = tryClean(fallbackUsername);
  if (cleanedUser.length >= 2) return cleanedUser;

  return "Hollow Owl";
}

function drawWaterDropIcon(ctx, cx, cy, size = 6) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 1.35);
  ctx.bezierCurveTo(
    cx + size * 1.15,
    cy - size * 0.1,
    cx + size * 1.1,
    cy + size * 1.15,
    cx,
    cy + size * 1.15
  );
  ctx.bezierCurveTo(
    cx - size * 1.1,
    cy + size * 1.15,
    cx - size * 1.15,
    cy - size * 0.1,
    cx,
    cy - size * 1.35
  );
  ctx.closePath();

  const dropGrad = ctx.createLinearGradient(cx, cy - size, cx, cy + size);
  dropGrad.addColorStop(0, "#bae6fd");
  dropGrad.addColorStop(1, "#38bdf8");
  ctx.fillStyle = dropGrad;
  ctx.fill();
  ctx.restore();
}

function getTreeStageInfo(waterCount) {
  if (waterCount >= 60) {
    return {
      stage: 5,
      level: 5,
      name: "Grand Conservatory Evergreen",
      title: "Grand Conservatory Evergreen",
      tiers: 5,
      scale: 1.0,
      hasStar: true,
      nextThreshold: null
    };
  }
  if (waterCount >= 40) {
    return {
      stage: 4,
      level: 4,
      name: "Starlit Balsam Fir",
      title: "Starlit Balsam Fir",
      tiers: 5,
      scale: 0.9,
      hasStar: true,
      nextThreshold: 60
    };
  }
  if (waterCount >= 25) {
    return {
      stage: 3,
      level: 3,
      name: "Lantern-Lit Pine",
      title: "Lantern-Lit Pine",
      tiers: 4,
      scale: 0.78,
      hasStar: false,
      nextThreshold: 40
    };
  }
  if (waterCount >= 10) {
    return {
      stage: 2,
      level: 2,
      name: "Thriving Conservatory Fir",
      title: "Thriving Conservatory Fir",
      tiers: 3,
      scale: 0.64,
      hasStar: false,
      nextThreshold: 25
    };
  }
  return {
    stage: 1,
    level: 1,
    name: "Winter Sapling",
    title: "Winter Sapling",
    tiers: 2,
    scale: 0.5,
    hasStar: false,
    nextThreshold: 10
  };
}

function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;

  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, outerRadius * 2.2);
  glow.addColorStop(0, "rgba(255, 224, 130, 0.95)");
  glow.addColorStop(0.5, "rgba(218, 165, 32, 0.45)");
  glow.addColorStop(1, "rgba(218, 165, 32, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius * 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  rot = (Math.PI / 2) * 3;
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = "#f6d365";
  ctx.fill();
  ctx.strokeStyle = "#fff5cc";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

async function renderCommunityTree(options = {}, fallbackCaretakers = null) {
  const treeName =
    options.tree_name || options.treeName || options.name || "Hollow Christmas Tree";

  const waterCount = Number(
    options.waterCount ??
    options.water_drops ??
    options.totalDrops ??
    options.totalWater ??
    options.drops ??
    options.water ??
    0
  );

  const rawOrnaments = options.ornamentColors ?? options.ornaments ?? [];
  const ornamentColors = Array.isArray(rawOrnaments)
    ? rawOrnaments.map(o => (typeof o === "string" ? o : o?.color || o?.ornament_color || "gold"))
    : [];

  const daysUntilChristmas = Number(
    options.daysUntilChristmas ?? options.daysLeft ?? options.daysRemaining ?? 16
  );

  const rawCaretakers =
    options.topCaretakers ??
    options.topWaterers ??
    options.caretakers ??
    options.contributors ??
    fallbackCaretakers ??
    [];

  const topCaretakers = Array.isArray(rawCaretakers)
    ? rawCaretakers.map(c => {
        const rawDisplay = c?.displayName || c?.username || c?.name || "";
        const rawFallback = c?.rawUsername || c?.username || (c?.user_id ? `Owl ${String(c.user_id).slice(-4)}` : "Owl");
        return {
          username: sanitizeCanvasName(rawDisplay, rawFallback),
          count: Number(c?.count ?? c?.drops ?? c?.water_count ?? c?.total ?? 1)
        };
      })
    : [];

  const width = 920;
  const height = 620;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const stageInfo = getTreeStageInfo(waterCount);

  // Twilight conservatory background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#0b131e");
  bg.addColorStop(0.55, "#132030");
  bg.addColorStop(1, "#0d1117");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle brass & glass conservatory arch panes
  ctx.save();
  ctx.strokeStyle = "rgba(197, 160, 89, 0.18)";
  ctx.lineWidth = 2;
  roundRect(ctx, 24, 24, width - 48, height - 48, 18);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(310, 310, 235, Math.PI, 0);
  ctx.lineTo(545, 550);
  ctx.lineTo(75, 550);
  ctx.closePath();
  ctx.fillStyle = "rgba(18, 32, 49, 0.55)";
  ctx.fill();
  ctx.strokeStyle = "rgba(197, 160, 89, 0.28)";
  ctx.stroke();

  for (let x = 155; x <= 465; x += 77.5) {
    ctx.beginPath();
    ctx.moveTo(x, 85);
    ctx.lineTo(x, 550);
    ctx.strokeStyle = "rgba(197, 160, 89, 0.10)";
    ctx.stroke();
  }
  ctx.restore();

  // Falling snow particles inside glasshouse
  ctx.save();
  for (let i = 0; i < 42; i++) {
    const sx = 90 + ((i * 97) % 440);
    const sy = 95 + ((i * 61) % 430);
    const sr = (i % 3) + 1.2;
    ctx.fillStyle = `rgba(235, 244, 255, ${0.18 + (i % 4) * 0.1})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Stone & brass planter box
  const centerX = 310;
  const baseY = 515;
  ctx.save();
  const planterGrad = ctx.createLinearGradient(centerX - 68, baseY, centerX + 68, baseY + 46);
  planterGrad.addColorStop(0, "#3b2316");
  planterGrad.addColorStop(0.5, "#5c3824");
  planterGrad.addColorStop(1, "#2a180f");
  ctx.fillStyle = planterGrad;
  roundRect(ctx, centerX - 66, baseY, 132, 42, 8);
  ctx.fill();
  ctx.strokeStyle = "#c5a059";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Trunk
  ctx.fillStyle = "#4a2c18";
  ctx.fillRect(centerX - 16, baseY - 46, 32, 48);
  ctx.restore();

  // Layered evergreen boughs
  const maxTreeHeight = 325 * stageInfo.scale;
  const maxHalfWidth = 158 * stageInfo.scale;
  const tiers = stageInfo.tiers;
  const bottomTreeY = baseY - 38;
  const topTreeY = bottomTreeY - maxTreeHeight;

  const ornamentAnchors = [];

  for (let t = 0; t < tiers; t++) {
    const progress = t / tiers;
    const tierBottomY = bottomTreeY - progress * (maxTreeHeight * 0.72);
    const tierTopY = tierBottomY - (maxTreeHeight / tiers) * 1.45;
    const tierHalfW = maxHalfWidth * (1 - progress * 0.68);

    const boughGrad = ctx.createLinearGradient(centerX - tierHalfW, tierTopY, centerX + tierHalfW, tierBottomY);
    boughGrad.addColorStop(0, "#184d37");
    boughGrad.addColorStop(0.5, "#1f6347");
    boughGrad.addColorStop(1, "#103626");

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(centerX, tierTopY);
    ctx.lineTo(centerX + tierHalfW, tierBottomY);
    ctx.quadraticCurveTo(centerX, tierBottomY + 14, centerX - tierHalfW, tierBottomY);
    ctx.closePath();
    ctx.fillStyle = boughGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(152, 216, 184, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const spotsOnTier = Math.max(2, Math.round((1 - progress * 0.5) * 6));
    for (let s = 0; s < spotsOnTier; s++) {
      const frac = spotsOnTier === 1 ? 0 : (s / (spotsOnTier - 1)) * 2 - 1;
      const ox = centerX + frac * (tierHalfW * 0.68);
      const oy = tierTopY + (tierBottomY - tierTopY) * (0.58 + (s % 2) * 0.18);
      ornamentAnchors.push({ x: ox, y: oy });
    }
  }

  // Warm fairy light garland
  ctx.save();
  for (let i = 0; i < ornamentAnchors.length; i += 2) {
    const pt = ornamentAnchors[i];
    const lightGlow = ctx.createRadialGradient(pt.x, pt.y - 6, 1, pt.x, pt.y - 6, 10);
    lightGlow.addColorStop(0, "rgba(255, 232, 163, 0.95)");
    lightGlow.addColorStop(1, "rgba(255, 200, 87, 0)");
    ctx.fillStyle = lightGlow;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - 6, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Render member ornaments
  const paletteMap = {
    crimson: "#b8293d",
    gold: "#e0b04b",
    emerald: "#2d8a68",
    sapphire: "#3568a8",
    plum: "#7a3b7d",
    pearl: "#e8e4d9"
  };

  const visibleOrnaments = Math.min(ornamentAnchors.length, Math.max(waterCount, ornamentColors.length));
  for (let i = 0; i < visibleOrnaments; i++) {
    const anchor = ornamentAnchors[i];
    const colorKey = ornamentColors[i % Math.max(1, ornamentColors.length)] || "gold";
    const fillHex = paletteMap[colorKey] || colorKey || "#e0b04b";

    ctx.save();
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 248, 225, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(anchor.x - 2.3, anchor.y - 2.3, 2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    ctx.fill();
    ctx.restore();
  }

  // Star topper once unlocked
  if (stageInfo.hasStar) {
    drawStar(ctx, centerX, topTreeY - 12, 5, 18, 8);
  }

  // Right-hand Conservatory Plaque & Stats Panel
  const panelX = 575;
  const panelY = 54;
  const panelW = 305;
  const panelH = 512;

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 34, 0.88)";
  roundRect(ctx, panelX, panelY, panelW, panelH, 14);
  ctx.fill();
  ctx.strokeStyle = "#c5a059";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#c5a059";
  ctx.font = `bold 13px Georgia, ${UI_FONT}`;
  ctx.fillText("THE CONSERVATORY", panelX + 22, panelY + 34);

  // Auto-scale title font so "The Hollow Christmas Tree" fits cleanly on one line
  const cleanTreeTitle = sanitizeCanvasName(treeName, "The Hollow Christmas Tree");
  ctx.fillStyle = "#f4efe6";
  ctx.font = cleanTreeTitle.length > 21
    ? `bold 18px Georgia, ${UI_FONT}`
    : `bold 21px Georgia, ${UI_FONT}`;
  ctx.fillText(cleanTreeTitle.slice(0, 27), panelX + 22, panelY + 64);

  ctx.fillStyle = "#9fb3c8";
  ctx.font = `14px ${UI_FONT}`;
  ctx.fillText(`Stage ${stageInfo.stage}: ${stageInfo.name}`, panelX + 22, panelY + 90);

  ctx.strokeStyle = "rgba(197, 160, 89, 0.25)";
  ctx.beginPath();
  ctx.moveTo(panelX + 22, panelY + 108);
  ctx.lineTo(panelX + panelW - 22, panelY + 108);
  ctx.stroke();

  ctx.fillStyle = "#e0b04b";
  ctx.font = `bold 26px Georgia, ${UI_FONT}`;
  ctx.fillText(`${waterCount}`, panelX + 22, panelY + 150);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = `12px ${UI_FONT}`;
  ctx.fillText("WATER DROPS", panelX + 22, panelY + 168);

  ctx.fillStyle = "#7dd3fc";
  ctx.font = `bold 26px Georgia, ${UI_FONT}`;
  ctx.fillText(`${Math.max(0, daysUntilChristmas)}d`, panelX + 165, panelY + 150);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = `12px ${UI_FONT}`;
  ctx.fillText("UNTIL DEC 25", panelX + 165, panelY + 168);

  const barX = panelX + 22;
  const barY = panelY + 196;
  const barW = panelW - 44;
  const barH = 14;
  const targetDrops = stageInfo.nextThreshold || 60;
  const pct = Math.min(1, waterCount / targetDrops);

  ctx.fillStyle = "#1e293b";
  roundRect(ctx, barX, barY, barW, barH, 7);
  ctx.fill();

  if (pct > 0) {
    const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    barGrad.addColorStop(0, "#2d8a68");
    barGrad.addColorStop(1, "#e0b04b");
    ctx.fillStyle = barGrad;
    roundRect(ctx, barX, barY, Math.max(14, barW * pct), barH, 7);
    ctx.fill();
  }

  ctx.fillStyle = "#94a3b8";
  ctx.font = `12px ${UI_FONT}`;
  ctx.fillText(
    stageInfo.nextThreshold
      ? `${waterCount} / ${stageInfo.nextThreshold} drops to next growth stage`
      : "Fully grown & crowned with the Conservatory Star!",
    barX,
    barY + 32
  );

  ctx.fillStyle = "#c5a059";
  ctx.font = `bold 13px Georgia, ${UI_FONT}`;
  ctx.fillText("TOP CARETAKERS", panelX + 22, panelY + 272);

  if (!topCaretakers.length) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = `13px ${UI_FONT}`;
    ctx.fillText("Reply to today's prompt in", panelX + 22, panelY + 302);
    ctx.fillText("#hollow-tree to water first!", panelX + 22, panelY + 322);
  } else {
    topCaretakers.slice(0, 5).forEach((c, idx) => {
      const rowY = panelY + 302 + idx * 28;
      ctx.fillStyle = idx === 0 ? "#f6d365" : "#e2e8f0";
      ctx.font = idx === 0 ? `bold 14px ${UI_FONT}` : `14px ${UI_FONT}`;
      const label = `${idx + 1}. ${c.username}`;
      ctx.fillText(label.slice(0, 20), panelX + 22, rowY);

      // Draw crisp count + vector water droplet icon (no missing emoji box)
      ctx.fillStyle = "#7dd3fc";
      ctx.font = `bold 13px ${UI_FONT}`;
      ctx.textAlign = "right";
      ctx.fillText(`${c.count}`, panelX + panelW - 38, rowY);
      ctx.textAlign = "left";
      drawWaterDropIcon(ctx, panelX + panelW - 27, rowY - 4, 5.5);
    });
  }

  ctx.fillStyle = "#94a3b8";
  ctx.font = `italic 12px Georgia, ${UI_FONT}`;
  ctx.fillText("Answer daily prompts in #hollow-tree", panelX + 22, panelY + 474);
  ctx.fillText("to grow the tree & hang ornaments.", panelX + 22, panelY + 492);
  ctx.restore();

  const buffer = canvas.toBuffer("image/png");
  const fileName = "hollow-christmas-tree.png";
  const attachment = new AttachmentBuilder(buffer, { name: fileName });

  return {
    attachment,
    fileName,
    stageInfo,
    stage: stageInfo,
    tier: stageInfo
  };
}

module.exports = {
  renderCommunityTree,
  renderCommunityTreeCard: renderCommunityTree,
  getTreeStageInfo
};
