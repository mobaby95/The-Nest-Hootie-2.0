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

let UI_FONT = "sans-serif";
if (fs.existsSync(ROBOTO_REGULAR)) {
  GlobalFonts.registerFromPath(ROBOTO_REGULAR, "Roboto");
  if (fs.existsSync(ROBOTO_BOLD)) {
    GlobalFonts.registerFromPath(ROBOTO_BOLD, "Roboto");
  }
  UI_FONT = "Roboto, sans-serif";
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

function sanitizeText(str, fallback = "") {
  if (!str) return fallback;
  const cleaned = String(str)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\u00C0-\u00FF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = text.split(" ");
  const lines = [];
  let current = "";

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:!?]*$/, "")}...`;
  }
  return lines;
}

function formatCountdownBadge(msRemaining) {
  if (msRemaining <= 1500) return "ALERT NOW";
  const totalMins = Math.ceil(msRemaining / 60000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function drawBrassHourglass(ctx, cx, cy, progress = 0.25, isAlert = false) {
  ctx.save();

  // Ambient candlelit halo behind hourglass
  const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 115);
  halo.addColorStop(0, isAlert ? "rgba(220, 38, 38, 0.34)" : "rgba(214, 173, 96, 0.28)");
  halo.addColorStop(0.6, "rgba(197, 160, 89, 0.08)");
  halo.addColorStop(1, "rgba(197, 160, 89, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 115, 0, Math.PI * 2);
  ctx.fill();

  // Outer brass astrolabe ring
  ctx.strokeStyle = isAlert ? "rgba(248, 113, 113, 0.45)" : "rgba(197, 160, 89, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const topY = cy - 58;
  const botY = cy + 58;
  const halfW = 38;

  // Glass bulbs
  ctx.beginPath();
  ctx.moveTo(cx - halfW, topY);
  ctx.lineTo(cx + halfW, topY);
  ctx.bezierCurveTo(cx + halfW, cy - 16, cx + 6, cy - 6, cx + 6, cy);
  ctx.bezierCurveTo(cx + 6, cy + 6, cx + halfW, cy + 16, cx + halfW, botY);
  ctx.lineTo(cx - halfW, botY);
  ctx.bezierCurveTo(cx - halfW, cy + 16, cx - 6, cy + 6, cx - 6, cy);
  ctx.bezierCurveTo(cx - 6, cy - 6, cx - halfW, cy - 16, cx - halfW, topY);
  ctx.closePath();

  const glassGrad = ctx.createLinearGradient(cx - halfW, topY, cx + halfW, botY);
  glassGrad.addColorStop(0, "rgba(255, 248, 231, 0.14)");
  glassGrad.addColorStop(0.5, "rgba(255, 248, 231, 0.04)");
  glassGrad.addColorStop(1, "rgba(255, 248, 231, 0.12)");
  ctx.fillStyle = glassGrad;
  ctx.fill();
  ctx.strokeStyle = isAlert ? "#f87171" : "#d4af37";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Golden sand inside glass
  const clamped = Math.max(0, Math.min(1, progress));
  const sandColor = isAlert ? "#ef4444" : "#e0b04b";
  ctx.fillStyle = sandColor;

  // Top sand remaining
  const topFill = 1 - clamped;
  if (topFill > 0.05) {
    const sandTopY = cy - 46 * topFill;
    const wTop = 32 * topFill;
    ctx.beginPath();
    ctx.moveTo(cx - wTop, sandTopY);
    ctx.lineTo(cx + wTop, sandTopY);
    ctx.lineTo(cx + 3, cy - 3);
    ctx.lineTo(cx - 3, cy - 3);
    ctx.closePath();
    ctx.fill();
  }

  // Falling sand stream
  if (!isAlert && topFill > 0.05) {
    ctx.fillRect(cx - 1.2, cy - 2, 2.4, 52);
  }

  // Bottom sand mound
  const botFill = Math.max(0.15, clamped);
  const moundH = 44 * botFill;
  ctx.beginPath();
  ctx.moveTo(cx - 34, botY - 3);
  ctx.quadraticCurveTo(cx, botY - 3 - moundH * 1.35, cx + 34, botY - 3);
  ctx.closePath();
  ctx.fill();

  // Brass top & bottom caps + side pillars
  const brassGrad = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
  brassGrad.addColorStop(0, "#7c5e26");
  brassGrad.addColorStop(0.5, "#f3d486");
  brassGrad.addColorStop(1, "#6b4f1d");

  ctx.fillStyle = brassGrad;
  roundRect(ctx, cx - 46, topY - 9, 92, 10, 4);
  ctx.fill();
  roundRect(ctx, cx - 46, botY - 1, 92, 10, 4);
  ctx.fill();

  ctx.fillRect(cx - 41, topY, 3.5, botY - topY);
  ctx.fillRect(cx + 37.5, topY, 3.5, botY - topY);

  ctx.restore();
}

async function renderReminderCard({
  id = 1,
  title = "NEST CHRONOMETER",
  message = "",
  durationLabel = "7 days",
  channelName = "general",
  nextRunAt = new Date().toISOString(),
  repeat = false,
  isAlert = false
}) {
  const width = 880;
  const height = 340;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // Deep espresso / midnight parchment backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#171211");
  bg.addColorStop(0.55, "#211917");
  bg.addColorStop(1, "#120e0d");
  roundRect(ctx, 0, 0, width, height, 22);
  ctx.fillStyle = bg;
  ctx.fill();

  // Double brass & crimson border
  roundRect(ctx, 10, 10, width - 20, height - 20, 16);
  ctx.strokeStyle = isAlert ? "rgba(220, 68, 68, 0.75)" : "rgba(197, 160, 89, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRect(ctx, 18, 18, width - 36, height - 36, 12);
  ctx.strokeStyle = "rgba(197, 160, 89, 0.2)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Left Hourglass Illustration
  const msLeft = Math.max(0, new Date(nextRunAt).getTime() - Date.now());
  drawBrassHourglass(ctx, 138, height / 2, isAlert ? 1 : 0.22, isAlert);

  // Right Content Area
  const contentX = 260;
  const contentW = width - contentX - 38;

  // Eyebrow badge
  ctx.fillStyle = isAlert ? "#f87171" : "#c5a059";
  ctx.font = `bold 12px Georgia, ${UI_FONT}`;
  const eyebrow = isAlert
    ? `ALERT TRIGGERED  •  REMINDER #${id}`
    : `COUNTDOWN ACTIVE  •  REMINDER #${id}`;
  ctx.fillText(eyebrow, contentX, 56);

  // Countdown Pill on top right
  const badgeText = isAlert ? "TIME'S UP" : `IN ${formatCountdownBadge(msLeft).toUpperCase()}`;
  ctx.font = `bold 13px ${UI_FONT}`;
  const badgeW = Math.max(112, ctx.measureText(badgeText).width + 26);
  const badgeX = width - 38 - badgeW;

  roundRect(ctx, badgeX, 36, badgeW, 28, 14);
  ctx.fillStyle = isAlert ? "rgba(185, 28, 28, 0.35)" : "rgba(197, 160, 89, 0.16)";
  ctx.fill();
  ctx.strokeStyle = isAlert ? "#f87171" : "#d4af37";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = isAlert ? "#fecaca" : "#f6d365";
  ctx.textAlign = "center";
  ctx.fillText(badgeText, badgeX + badgeW / 2, 55);
  ctx.textAlign = "left";

  // Main Title
  const cleanTitle = sanitizeText(title, "NEST REMINDER");
  ctx.fillStyle = "#f5efe6";
  ctx.font = `bold 24px Georgia, ${UI_FONT}`;
  ctx.fillText(cleanTitle.slice(0, 34), contentX, 94);

  // Divider line
  ctx.strokeStyle = "rgba(197, 160, 89, 0.25)";
  ctx.beginPath();
  ctx.moveTo(contentX, 112);
  ctx.lineTo(width - 38, 112);
  ctx.stroke();

  // Reminder Message Body
  const cleanMessage = sanitizeText(message, "Scheduled server alert.");
  ctx.fillStyle = "#e6dfd5";
  ctx.font = `17px ${UI_FONT}`;
  const lines = wrapLines(ctx, cleanMessage, contentW, 3);
  lines.forEach((line, idx) => {
    ctx.fillText(line, contentX, 146 + idx * 28);
  });

  // Bottom Metadata Bar
  const footerY = 250;
  roundRect(ctx, contentX, footerY, contentW, 52, 10);
  ctx.fillStyle = "rgba(12, 9, 8, 0.55)";
  ctx.fill();
  ctx.strokeStyle = "rgba(197, 160, 89, 0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const cleanChannel = sanitizeText(channelName, "channel");
  ctx.fillStyle = "#c5a059";
  ctx.font = `bold 12px ${UI_FONT}`;
  ctx.fillText("CHANNEL", contentX + 18, footerY + 21);
  ctx.fillStyle = "#f5efe6";
  ctx.font = `13px ${UI_FONT}`;
  ctx.fillText(`#${cleanChannel.slice(0, 18)}`, contentX + 18, footerY + 40);

  ctx.fillStyle = "#c5a059";
  ctx.font = `bold 12px ${UI_FONT}`;
  ctx.fillText("DURATION", contentX + 210, footerY + 21);
  ctx.fillStyle = "#f5efe6";
  ctx.font = `13px ${UI_FONT}`;
  ctx.fillText(`${durationLabel} (${repeat ? "Recurring" : "One-Time"})`, contentX + 210, footerY + 40);

  const fileName = `nest-reminder-${id}.png`;
  const attachment = new AttachmentBuilder(canvas.toBuffer("image/png"), { name: fileName });

  return { attachment, fileName };
}

module.exports = { renderReminderCard };
