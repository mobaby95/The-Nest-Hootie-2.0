const { PermissionFlagsBits, AttachmentBuilder } = require("discord.js");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const db = require("../../database");
const { COLORS } = require("../config/constants");
const { makeEmbed } = require("../utils/embeds");

db.exec(`
  CREATE TABLE IF NOT EXISTS nest_jail (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    jailed_by TEXT NOT NULL,
    reason TEXT DEFAULT 'Time-out in The Naughty Nest',
    release_at TEXT,
    saved_roles_json TEXT DEFAULT '[]',
    active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

let schedulerStarted = false;
let activeClient = null;
const pendingTimers = new Map();

function findJailRole(guild) {
  const envRoleId = (process.env.JAIL_ROLE_ID || "").trim();
  if (envRoleId && guild.roles.cache.has(envRoleId)) {
    return guild.roles.cache.get(envRoleId);
  }
  return guild.roles.cache.find(r => {
    const n = r.name.toLowerCase();
    return !r.managed && r.id !== guild.id && (n.includes("naughty") || n.includes("jail") || n.includes("time-out") || n.includes("timeout"));
  }) || null;
}

function findJailChannel(guild) {
  const envChanId = (process.env.JAIL_CHANNEL_ID || "").trim();
  if (envChanId && guild.channels.cache.has(envChanId)) {
    return guild.channels.cache.get(envChanId);
  }
  return guild.channels.cache.find(c => {
    const n = c.name.toLowerCase();
    return c.isTextBased() && (n.includes("naughty-nest") || n.includes("jail"));
  }) || null;
}

function findGeneralChannel(guild) {
  const envGenId = (process.env.GENERAL_CHANNEL_ID || "").trim();
  if (envGenId && guild.channels.cache.has(envGenId)) {
    return guild.channels.cache.get(envGenId);
  }
  return guild.channels.cache.find(c => {
    const n = c.name.toLowerCase();
    return c.isTextBased() && (n.includes("general-chat") || n === "general");
  }) || null;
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

function cagePath(ctx, cx, topY, width, height) {
  const halfW = width / 2;
  const domeH = width * 0.45;
  const archTopY = topY + 22;
  const springY = archTopY + domeH;
  const bottomY = topY + height;

  ctx.beginPath();
  ctx.moveTo(cx - halfW, bottomY);
  ctx.lineTo(cx - halfW, springY);
  ctx.quadraticCurveTo(cx - halfW, archTopY, cx, archTopY);
  ctx.quadraticCurveTo(cx + halfW, archTopY, cx + halfW, springY);
  ctx.lineTo(cx + halfW, bottomY);
  ctx.closePath();
}

async function renderNaughtyNestCard(user, minutes, reason) {
  const width = 840;
  const height = 440;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#14100e");
  bgGrad.addColorStop(0.5, "#1c1613");
  bgGrad.addColorStop(1, "#100d0b");
  ctx.fillStyle = bgGrad;
  roundRect(ctx, 0, 0, width, height, 20);
  ctx.fill();

  const candleGlow = ctx.createRadialGradient(170, 250, 15, 170, 250, 210);
  candleGlow.addColorStop(0, "rgba(212, 163, 89, 0.22)");
  candleGlow.addColorStop(0.55, "rgba(138, 90, 43, 0.08)");
  candleGlow.addColorStop(1, "rgba(20, 16, 14, 0)");
  ctx.fillStyle = candleGlow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#c5a059";
  ctx.lineWidth = 3;
  roundRect(ctx, 6, 6, width - 12, height - 12, 16);
  ctx.stroke();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.32)";
  ctx.lineWidth = 1.2;
  roundRect(ctx, 14, 14, width - 28, height - 28, 12);
  ctx.stroke();

  const headerGrad = ctx.createLinearGradient(28, 26, width - 28, 26);
  headerGrad.addColorStop(0, "#241914");
  headerGrad.addColorStop(0.5, "#2f2019");
  headerGrad.addColorStop(1, "#241914");
  ctx.fillStyle = headerGrad;
  roundRect(ctx, 28, 26, width - 56, 60, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.55)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 28, 26, width - 56, 60, 10);
  ctx.stroke();

  ctx.fillStyle = "#e6c785";
  ctx.font = "bold 25px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("WELCOME TO THE NAUGHTY NEST", width / 2, 64);
  ctx.textAlign = "left";

  const cageCx = 168;
  const cageTopY = 104;
  const cageW = 198;
  const cageH = 300;
  const archTopY = cageTopY + 22;
  const bottomY = cageTopY + cageH;

  ctx.save();
  ctx.strokeStyle = "#c5a059";
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cageCx, cageTopY + 12, 11, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  cagePath(ctx, cageCx, cageTopY, cageW, cageH);
  ctx.clip();

  try {
    const avatarUrl = user.displayAvatarURL({ extension: "png", size: 512 });
    const avatarImg = await loadImage(avatarUrl);
    ctx.drawImage(avatarImg, cageCx - cageW / 2, archTopY, cageW, bottomY - archTopY);
  } catch {
    ctx.fillStyle = "#1f1916";
    ctx.fillRect(cageCx - cageW / 2, archTopY, cageW, bottomY - archTopY);
  }

  ctx.fillStyle = "rgba(42, 28, 18, 0.16)";
  ctx.fillRect(cageCx - cageW / 2, archTopY, cageW, bottomY - archTopY);
  ctx.restore();

  const barCount = 7;
  for (let i = 1; i < barCount; i++) {
    const bx = cageCx - cageW / 2 + (cageW / barCount) * i;
    ctx.strokeStyle = "#cfa85b";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(bx, archTopY + 6);
    ctx.lineTo(bx, bottomY);
    ctx.stroke();
  }

  [archTopY + 96, archTopY + 188].forEach(hy => {
    ctx.strokeStyle = "#b38b42";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cageCx - cageW / 2, hy);
    ctx.lineTo(cageCx + cageW / 2, hy);
    ctx.stroke();
  });

  cagePath(ctx, cageCx, cageTopY, cageW, cageH);
  ctx.strokeStyle = "#d4af64";
  ctx.lineWidth = 5.5;
  ctx.stroke();

  ctx.fillStyle = "#8c682b";
  roundRect(ctx, cageCx - cageW / 2 - 5, bottomY - 9, cageW + 10, 13, 4);
  ctx.fill();
  ctx.strokeStyle = "#e6c785";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  const panelX = 300;
  const panelY = 110;
  const panelW = width - panelX - 28;
  const panelH = 294;

  ctx.fillStyle = "rgba(30, 23, 19, 0.92)";
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.42)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.stroke();

  ctx.fillStyle = "#c5a059";
  ctx.font = "bold 13px Georgia, serif";
  ctx.fillText("NEWEST BIRDBRAIN IN RESIDENCE", panelX + 26, panelY + 38);

  ctx.fillStyle = "#f5efe6";
  ctx.font = "bold 32px Georgia, serif";
  ctx.fillText(user.username.slice(0, 20), panelX + 26, panelY + 78);

  ctx.strokeStyle = "rgba(197, 160, 89, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(panelX + 26, panelY + 96);
  ctx.lineTo(panelX + panelW - 26, panelY + 96);
  ctx.stroke();

  ctx.fillStyle = "#d6ccc2";
  ctx.font = "italic 17px Georgia, serif";
  ctx.fillText("Grab a seed cup and reflect upon your deeds.", panelX + 26, panelY + 126);
  ctx.fillText("Hootie is watching from the rafters!", panelX + 26, panelY + 152);

  const boxX = panelX + 22;
  const boxY = panelY + 178;
  const boxW = panelW - 44;
  const boxH = 92;

  ctx.fillStyle = "#17120f";
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.35)";
  ctx.lineWidth = 1.2;
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.stroke();

  const sentenceLabel = minutes > 0
    ? `SENTENCE: ${minutes} MINUTE${minutes === 1 ? "" : "S"} IN THE COOP`
    : "SENTENCE: INDEFINITE TIME IN THE COOP";

  ctx.fillStyle = "#e6c785";
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillText(sentenceLabel, boxX + 20, boxY + 36);

  ctx.fillStyle = "#c9bfb5";
  ctx.font = "15px Georgia, serif";
  const shortReason = reason.length > 44 ? `${reason.slice(0, 41)}...` : reason;
  ctx.fillText(`REASON: ${shortReason}`, boxX + 20, boxY + 67);

  const buffer = canvas.toBuffer("image/png");
  return new AttachmentBuilder(buffer, { name: "naughty-nest.png" });
}

async function renderPublicJailNoticeCard(user, minutes, reason) {
  const width = 840;
  const height = 400;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#14100e");
  bgGrad.addColorStop(0.5, "#1c1613");
  bgGrad.addColorStop(1, "#100d0b");
  ctx.fillStyle = bgGrad;
  roundRect(ctx, 0, 0, width, height, 20);
  ctx.fill();

  const candleGlow = ctx.createRadialGradient(165, 240, 15, 165, 240, 195);
  candleGlow.addColorStop(0, "rgba(212, 163, 89, 0.20)");
  candleGlow.addColorStop(0.55, "rgba(138, 90, 43, 0.07)");
  candleGlow.addColorStop(1, "rgba(20, 16, 14, 0)");
  ctx.fillStyle = candleGlow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#c5a059";
  ctx.lineWidth = 3;
  roundRect(ctx, 6, 6, width - 12, height - 12, 16);
  ctx.stroke();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.32)";
  ctx.lineWidth = 1.2;
  roundRect(ctx, 14, 14, width - 28, height - 28, 12);
  ctx.stroke();

  const headerGrad = ctx.createLinearGradient(28, 26, width - 28, 26);
  headerGrad.addColorStop(0, "#241914");
  headerGrad.addColorStop(0.5, "#2f2019");
  headerGrad.addColorStop(1, "#241914");
  ctx.fillStyle = headerGrad;
  roundRect(ctx, 28, 26, width - 56, 58, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.55)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 28, 26, width - 56, 58, 10);
  ctx.stroke();

  ctx.fillStyle = "#e6c785";
  ctx.font = "bold 24px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("DISPATCH FROM THE HEARTH", width / 2, 63);
  ctx.textAlign = "left";

  const cx = 165;
  const cy = 236;
  const radius = 84;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  try {
    const avatarUrl = user.displayAvatarURL({ extension: "png", size: 512 });
    const avatarImg = await loadImage(avatarUrl);
    ctx.drawImage(avatarImg, cx - radius, cy - radius, radius * 2, radius * 2);
  } catch {
    ctx.fillStyle = "#1f1916";
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  ctx.restore();

  ctx.strokeStyle = "#d4af64";
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(230, 199, 133, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
  ctx.stroke();

  const panelX = 295;
  const panelY = 108;
  const panelW = width - panelX - 28;
  const panelH = 258;

  ctx.fillStyle = "rgba(30, 23, 19, 0.92)";
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.42)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.stroke();

  ctx.fillStyle = "#c5a059";
  ctx.font = "bold 13px Georgia, serif";
  ctx.fillText("ESCORTED TO THE NAUGHTY NEST", panelX + 26, panelY + 36);

  ctx.fillStyle = "#f5efe6";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(user.username.slice(0, 20), panelX + 26, panelY + 74);

  ctx.strokeStyle = "rgba(197, 160, 89, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(panelX + 26, panelY + 90);
  ctx.lineTo(panelX + panelW - 26, panelY + 90);
  ctx.stroke();

  ctx.fillStyle = "#d6ccc2";
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillText("Hootie swooped down and escorted this owl", panelX + 26, panelY + 118);
  ctx.fillText("to The Naughty Nest for a quiet time-out.", panelX + 26, panelY + 141);

  const boxX = panelX + 22;
  const boxY = panelY + 160;
  const boxW = panelW - 44;
  const boxH = 78;

  ctx.fillStyle = "#17120f";
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.35)";
  ctx.lineWidth = 1.2;
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.stroke();

  const sentenceLabel = minutes > 0
    ? `SENTENCE: ${minutes} MINUTE${minutes === 1 ? "" : "S"} IN THE COOP`
    : "SENTENCE: INDEFINITE TIME IN THE COOP";

  ctx.fillStyle = "#e6c785";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(sentenceLabel, boxX + 18, boxY + 31);

  ctx.fillStyle = "#c9bfb5";
  ctx.font = "14px Georgia, serif";
  const shortReason = reason.length > 46 ? `${reason.slice(0, 43)}...` : reason;
  ctx.fillText(`REASON: ${shortReason}`, boxX + 18, boxY + 58);

  const buffer = canvas.toBuffer("image/png");
  return new AttachmentBuilder(buffer, { name: "naughty-nest-notice.png" });
}

async function renderReleaseCard(user, releasedByText, reason) {
  const width = 840;
  const height = 400;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#121512");
  bgGrad.addColorStop(0.5, "#181d18");
  bgGrad.addColorStop(1, "#0f120f");
  ctx.fillStyle = bgGrad;
  roundRect(ctx, 0, 0, width, height, 20);
  ctx.fill();

  const lanternGlow = ctx.createRadialGradient(165, 240, 15, 165, 240, 195);
  lanternGlow.addColorStop(0, "rgba(116, 179, 142, 0.20)");
  lanternGlow.addColorStop(0.55, "rgba(197, 160, 89, 0.08)");
  lanternGlow.addColorStop(1, "rgba(18, 21, 18, 0)");
  ctx.fillStyle = lanternGlow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#c5a059";
  ctx.lineWidth = 3;
  roundRect(ctx, 6, 6, width - 12, height - 12, 16);
  ctx.stroke();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.32)";
  ctx.lineWidth = 1.2;
  roundRect(ctx, 14, 14, width - 28, height - 28, 12);
  ctx.stroke();

  const headerGrad = ctx.createLinearGradient(28, 26, width - 28, 26);
  headerGrad.addColorStop(0, "#19261d");
  headerGrad.addColorStop(0.5, "#223327");
  headerGrad.addColorStop(1, "#19261d");
  ctx.fillStyle = headerGrad;
  roundRect(ctx, 28, 26, width - 56, 58, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.55)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 28, 26, width - 56, 58, 10);
  ctx.stroke();

  ctx.fillStyle = "#e6c785";
  ctx.font = "bold 24px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("FREEDOM UNLOCKED — COOP DOOR OPEN", width / 2, 63);
  ctx.textAlign = "left";

  const cx = 165;
  const cy = 236;
  const radius = 84;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  try {
    const avatarUrl = user.displayAvatarURL({ extension: "png", size: 512 });
    const avatarImg = await loadImage(avatarUrl);
    ctx.drawImage(avatarImg, cx - radius, cy - radius, radius * 2, radius * 2);
  } catch {
    ctx.fillStyle = "#1c241e";
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  ctx.restore();

  ctx.strokeStyle = "#d4af64";
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(143, 196, 163, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
  ctx.stroke();

  const panelX = 295;
  const panelY = 108;
  const panelW = width - panelX - 28;
  const panelH = 258;

  ctx.fillStyle = "rgba(25, 31, 26, 0.92)";
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.42)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.stroke();

  ctx.fillStyle = "#8fc4a3";
  ctx.font = "bold 13px Georgia, serif";
  ctx.fillText("RELEASED FROM THE NAUGHTY NEST", panelX + 26, panelY + 36);

  ctx.fillStyle = "#f5efe6";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(user.username.slice(0, 20), panelX + 26, panelY + 74);

  ctx.strokeStyle = "rgba(197, 160, 89, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(panelX + 26, panelY + 90);
  ctx.lineTo(panelX + panelW - 26, panelY + 90);
  ctx.stroke();

  ctx.fillStyle = "#d6ccc2";
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillText("The coop latch has been lifted and this owl's", panelX + 26, panelY + 118);
  ctx.fillText("perch and server roles have been restored.", panelX + 26, panelY + 141);

  const boxX = panelX + 22;
  const boxY = panelY + 160;
  const boxW = panelW - 44;
  const boxH = 78;

  ctx.fillStyle = "#121713";
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(197, 160, 89, 0.35)";
  ctx.lineWidth = 1.2;
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.stroke();

  ctx.fillStyle = "#8fc4a3";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(`STATUS: ${releasedByText.toUpperCase()}`, boxX + 18, boxY + 31);

  ctx.fillStyle = "#c9bfb5";
  ctx.font = "14px Georgia, serif";
  const shortReason = (reason || "Time served").length > 44
    ? `${reason.slice(0, 41)}...`
    : (reason || "Time served");
  ctx.fillText(`ORIGINAL CHARGE: ${shortReason}`, boxX + 18, boxY + 58);

  const buffer = canvas.toBuffer("image/png");
  return new AttachmentBuilder(buffer, { name: "naughty-nest-release.png" });
}

function clearPendingTimer(guildId, userId) {
  const key = `${guildId}:${userId}`;
  if (pendingTimers.has(key)) {
    clearTimeout(pendingTimers.get(key));
    pendingTimers.delete(key);
  }
}

async function releaseMemberFromJail(guild, record, releasedBy = "Timer Expired") {
  clearPendingTimer(record.guild_id, record.user_id);

  // Atomically claim the release so timer + interval never double-post
  const result = db.prepare(`UPDATE nest_jail SET active = 0 WHERE id = ? AND active = 1`).run(record.id);
  if (result.changes === 0) return null;

  const member = await guild.members.fetch(record.user_id).catch(() => null);
  if (!member) return null;

  const jailRole = findJailRole(guild);
  if (jailRole && member.roles.cache.has(jailRole.id)) {
    await member.roles.remove(jailRole.id, `Released from The Naughty Nest (${releasedBy})`).catch(() => {});
  }

  let savedRoles = [];
  try {
    savedRoles = JSON.parse(record.saved_roles_json || "[]");
  } catch {
    savedRoles = [];
  }

  const botHighestPos = guild.members.me?.roles?.highest?.position || 0;
  const restorable = savedRoles.filter(roleId => {
    const role = guild.roles.cache.get(roleId);
    return role && !role.managed && role.id !== guild.id && role.id !== jailRole?.id && role.position < botHighestPos;
  });

  if (restorable.length) {
    await member.roles.add(restorable, `Restored roles after Naughty Nest release`).catch(() => {});
  }

  return member.user;
}

async function announceRelease(guild, user, releasedByLabel, reason, skipChannelId = null) {
  const jailChannel = findJailChannel(guild);
  const generalChannel = findGeneralChannel(guild);

  const buildReleaseEmbed = () =>
    makeEmbed(
      "🕊️ FREEDOM UNLOCKED!",
      `<@${user.id}> has been released from **The Naughty Nest** and their roles have been restored!\n\n` +
      `**Release:** ${releasedByLabel}\n` +
      `**Original Reason:** ${reason || "Time-out in The Naughty Nest"}`,
      COLORS.gold || 0xc5a059
    ).setImage("attachment://naughty-nest-release.png");

  if (jailChannel && jailChannel.id !== skipChannelId) {
    const jailAttachment = await renderReleaseCard(user, releasedByLabel, reason);
    await jailChannel.send({
      content: `<@${user.id}>`,
      embeds: [buildReleaseEmbed()],
      files: [jailAttachment]
    }).catch(() => {});
  }

  if (generalChannel && generalChannel.id !== skipChannelId && generalChannel.id !== jailChannel?.id) {
    const genAttachment = await renderReleaseCard(user, releasedByLabel, reason);
    await generalChannel.send({
      embeds: [buildReleaseEmbed()],
      files: [genAttachment]
    }).catch(() => {});
  }
}

function scheduleExactRelease(client, record) {
  if (!client || !record || !record.release_at) return;
  clearPendingTimer(record.guild_id, record.user_id);

  const delayMs = Math.max(500, new Date(record.release_at).getTime() - Date.now());
  // Cap setTimeout at 24 days (Node 32-bit int limit); interval handles longer sentences
  if (delayMs > 24 * 24 * 60 * 60 * 1000) return;

  const key = `${record.guild_id}:${record.user_id}`;
  const timer = setTimeout(async () => {
    pendingTimers.delete(key);
    try {
      const freshRecord = db.prepare(`SELECT * FROM nest_jail WHERE id = ? AND active = 1`).get(record.id);
      if (!freshRecord) return;
      const guild = client.guilds.cache.get(freshRecord.guild_id);
      if (!guild) return;

      const user = await releaseMemberFromJail(guild, freshRecord, "Sentence Completed");
      if (user) {
        await announceRelease(guild, user, "Sentence Completed", freshRecord.reason);
      }
    } catch (err) {
      console.error("Exact jail release timer error:", err);
    }
  }, delayMs);

  pendingTimers.set(key, timer);
}

async function checkExpiredJailSentences(client) {
  const c = client || activeClient;
  if (!c) return;

  const nowIso = new Date().toISOString();
  const expired = db.prepare(`
    SELECT * FROM nest_jail
    WHERE active = 1 AND release_at IS NOT NULL AND release_at <= ?
  `).all(nowIso);

  for (const record of expired) {
    const guild = c.guilds.cache.get(record.guild_id);
    if (!guild) {
      db.prepare(`UPDATE nest_jail SET active = 0 WHERE id = ?`).run(record.id);
      continue;
    }

    const user = await releaseMemberFromJail(guild, record, "Sentence Completed");
    if (user) {
      await announceRelease(guild, user, "Sentence Completed", record.reason);
    }
  }
}

function startJailScheduler(client) {
  if (client) activeClient = client;
  if (schedulerStarted) return;
  schedulerStarted = true;

  // Re-arm exact timers for any active sentences in the DB
  const activeTimed = db.prepare(`
    SELECT * FROM nest_jail WHERE active = 1 AND release_at IS NOT NULL
  `).all();
  for (const rec of activeTimed) {
    scheduleExactRelease(activeClient, rec);
  }

  checkExpiredJailSentences(activeClient).catch(() => {});
  setInterval(() => {
    checkExpiredJailSentences(activeClient).catch(err => console.error("Jail scheduler error:", err));
  }, 5 * 1000);
}

async function handleJailCommand(interaction) {
  // Self-start the scheduler automatically even if index.js doesn't call startJailScheduler
  if (interaction.client) {
    startJailScheduler(interaction.client);
  }

  if (!interaction.guildId) {
    await interaction.reply({ content: "The Naughty Nest commands can only be used inside the server.", ephemeral: true });
    return;
  }

  const subcommand = interaction.options.getSubcommand();
  const guild = interaction.guild;

  if (subcommand === "status" || subcommand === "list") {
    const activeRows = db.prepare(`
      SELECT * FROM nest_jail WHERE guild_id = ? AND active = 1 ORDER BY id DESC
    `).all(guild.id);

    if (!activeRows.length) {
      await interaction.reply({
        embeds: [
          makeEmbed(
            "⛓️ THE NAUGHTY NEST — ALL CLEAR",
            "Nobody is currently stuck in the coop.",
            COLORS.charcoal
          )
        ]
      });
      return;
    }

    const lines = activeRows.map(r => {
      const releaseText = r.release_at
        ? `Freedom unlocks: <t:${Math.floor(new Date(r.release_at).getTime() / 1000)}:R>`
        : "Freedom unlocks: when released by staff";
      return `• <@${r.user_id}> — *${r.reason}* (${releaseText})`;
    }).join("\n");

    await interaction.reply({
      embeds: [
        makeEmbed("🪶 CURRENTLY IN THE NAUGHTY NEST", lines, COLORS.burgundy)
      ]
    });
    return;
  }

  const hasPerm =
    interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);

  if (!hasPerm) {
    await interaction.reply({
      content: "Only staff with **Moderate Members** or **Manage Roles** permission can lock or release members.",
      ephemeral: true
    });
    return;
  }

  if (subcommand === "lock") {
    const targetUser = interaction.options.getUser("member", true);
    const minutes = interaction.options.getInteger("minutes") || 0;
    const reason = (interaction.options.getString("reason") || "Time-out in The Naughty Nest").trim();

    if (targetUser.bot || targetUser.id === interaction.user.id) {
      await interaction.reply({ content: "You cannot send yourself or a bot to The Naughty Nest.", ephemeral: true });
      return;
    }

    const member = await guild.members.fetch(targetUser.id).catch(() => null);
    if (!member) {
      await interaction.reply({ content: "Could not find that member in the server.", ephemeral: true });
      return;
    }

    const jailRole = findJailRole(guild);
    if (!jailRole) {
      await interaction.reply({
        content: "Could not find a jail role. Make sure you have a role with `Naughty` or `Jail` in its name.",
        ephemeral: true
      });
      return;
    }

    const botHighestPos = guild.members.me?.roles?.highest?.position || 0;
    if (jailRole.position >= botHighestPos) {
      await interaction.reply({
        content: `I cannot assign **${jailRole.name}** because my bot role is below it in **Server Settings → Roles**. Drag Hootie above it and try again.`,
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply();

    const removableRoles = member.roles.cache.filter(
      r => !r.managed && r.id !== guild.id && r.id !== jailRole.id && r.position < botHighestPos
    );
    const savedRoleIds = [...removableRoles.keys()];

    clearPendingTimer(guild.id, targetUser.id);
    db.prepare(`UPDATE nest_jail SET active = 0 WHERE guild_id = ? AND user_id = ? AND active = 1`).run(guild.id, targetUser.id);

    const releaseAt = minutes > 0 ? new Date(Date.now() + minutes * 60 * 1000).toISOString() : null;

    const insertInfo = db.prepare(`
      INSERT INTO nest_jail (guild_id, user_id, jailed_by, reason, release_at, saved_roles_json, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(guild.id, targetUser.id, interaction.user.id, reason, releaseAt, JSON.stringify(savedRoleIds));

    // Schedule exact second-accurate release timer
    if (releaseAt) {
      scheduleExactRelease(interaction.client, {
        id: Number(insertInfo.lastInsertRowid),
        guild_id: guild.id,
        user_id: targetUser.id,
        reason,
        release_at: releaseAt,
        saved_roles_json: JSON.stringify(savedRoleIds)
      });
    }

    if (removableRoles.size) {
      await member.roles.remove(removableRoles, `Sent to The Naughty Nest by ${interaction.user.username}`).catch(() => {});
    }
    await member.roles.add(jailRole, `Sent to The Naughty Nest by ${interaction.user.username}`).catch(() => {});

    const durationText = minutes > 0 ? `**${minutes} minute(s)**` : "**an indefinite stay**";
    const freedomText = releaseAt
      ? `<t:${Math.floor(new Date(releaseAt).getTime() / 1000)}:R>`
      : "Until released by staff";

    const jailChannel = findJailChannel(guild);
    const generalChannel = findGeneralChannel(guild);
    const jailMention = jailChannel ? `<#${jailChannel.id}>` : "**#the-naughty-nest**";

    const welcomeEmbed = makeEmbed(
      "🪶 WELCOME TO THE NAUGHTY NEST!",
      `Pull up a perch, <@${targetUser.id}>! You're stuck in the coop for ${durationText}.\n\n` +
      `**Why you're here:** ${reason}\n` +
      `**Freedom unlocks:** ${freedomText}`,
      COLORS.gold || 0xc5a059
    ).setImage("attachment://naughty-nest.png");

    const publicNoticeEmbed = makeEmbed(
      "🕯️ SENT TO THE NAUGHTY NEST!",
      `Hootie swooped down and escorted <@${targetUser.id}> to ${jailMention} for ${durationText}.\n\n` +
      `**Reason:** ${reason}\n` +
      `**Freedom unlocks:** ${freedomText}`,
      COLORS.gold || 0xc5a059
    ).setImage("attachment://naughty-nest-notice.png");

    if (jailChannel && interaction.channelId === jailChannel.id) {
      const cardAttachment = await renderNaughtyNestCard(targetUser, minutes, reason);
      await interaction.editReply({
        embeds: [welcomeEmbed],
        files: [cardAttachment]
      });
    } else {
      const noticeAttachment = await renderPublicJailNoticeCard(targetUser, minutes, reason);
      await interaction.editReply({
        embeds: [publicNoticeEmbed],
        files: [noticeAttachment]
      });

      if (jailChannel) {
        const cardAttachment = await renderNaughtyNestCard(targetUser, minutes, reason);
        await jailChannel.send({
          content: `<@${targetUser.id}>`,
          embeds: [welcomeEmbed],
          files: [cardAttachment]
        }).catch(() => {});
      }
    }

    if (generalChannel && generalChannel.id !== interaction.channelId && generalChannel.id !== jailChannel?.id) {
      const noticeAttachment = await renderPublicJailNoticeCard(targetUser, minutes, reason);
      await generalChannel.send({
        embeds: [publicNoticeEmbed],
        files: [noticeAttachment]
      }).catch(() => {});
    }

    return;
  }

  if (subcommand === "release") {
    const targetUser = interaction.options.getUser("member", true);
    const activeRecord = db.prepare(`
      SELECT * FROM nest_jail WHERE guild_id = ? AND user_id = ? AND active = 1 ORDER BY id DESC LIMIT 1
    `).get(guild.id, targetUser.id);

    const member = await guild.members.fetch(targetUser.id).catch(() => null);
    const jailRole = findJailRole(guild);

    if (!activeRecord && !(member && jailRole && member.roles.cache.has(jailRole.id))) {
      await interaction.reply({
        content: `<@${targetUser.id}> does not have an active Naughty Nest sentence.`,
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply();

    let reason = "Time-out in The Naughty Nest";
    if (activeRecord) {
      reason = activeRecord.reason || reason;
      await releaseMemberFromJail(guild, activeRecord, interaction.user.username);
    } else if (member && jailRole) {
      await member.roles.remove(jailRole.id, `Released by ${interaction.user.username}`).catch(() => {});
    }

    const releasedByLabel = `Pardoned early by ${interaction.user.username}`;
    const releaseEmbed = makeEmbed(
      "🕊️ FREEDOM UNLOCKED!",
      `<@${targetUser.id}> has been released from **The Naughty Nest** by <@${interaction.user.id}> and their roles have been restored!\n\n` +
      `**Release:** ${releasedByLabel}\n` +
      `**Original Reason:** ${reason}`,
      COLORS.gold || 0xc5a059
    ).setImage("attachment://naughty-nest-release.png");

    const replyAttachment = await renderReleaseCard(targetUser, releasedByLabel, reason);
    await interaction.editReply({
      embeds: [releaseEmbed],
      files: [replyAttachment]
    });

    await announceRelease(guild, targetUser, releasedByLabel, reason, interaction.channelId);
  }
}

module.exports = {
  handleJailCommand,
  startJailScheduler,
  restoreJailTimers: startJailScheduler,
  checkExpiredJailSentences
};
