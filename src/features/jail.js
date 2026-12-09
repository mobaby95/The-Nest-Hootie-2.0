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
  const archTopY = topY + 20;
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
  const width = 820;
  const height = 430;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // Outer warm sunset-to-plum gradient border
  const borderGrad = ctx.createLinearGradient(0, 0, width, height);
  borderGrad.addColorStop(0, "#f59e0b");
  borderGrad.addColorStop(0.5, "#ec4899");
  borderGrad.addColorStop(1, "#f97316");
  ctx.fillStyle = borderGrad;
  roundRect(ctx, 0, 0, width, height, 24);
  ctx.fill();

  // Inner dark obsidian card
  ctx.fillStyle = "#110f17";
  roundRect(ctx, 8, 8, width - 16, height - 16, 18);
  ctx.fill();

  // Top banner bar
  ctx.fillStyle = "#261429";
  roundRect(ctx, 28, 24, width - 56, 62, 14);
  ctx.fill();

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("WELCOME TO THE NAUGHTY NEST!", width / 2, 65);
  ctx.textAlign = "left";

  // Left: Avatar inside golden birdcage
  const cageCx = 165;
  const cageTopY = 104;
  const cageW = 196;
  const cageH = 294;
  const archTopY = cageTopY + 20;
  const bottomY = cageTopY + cageH;

  // Hanging ring at top of cage
  ctx.save();
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cageCx, cageTopY + 11, 11, 0, Math.PI * 2);
  ctx.stroke();

  // Clip avatar inside the birdcage silhouette
  ctx.save();
  cagePath(ctx, cageCx, cageTopY, cageW, cageH);
  ctx.clip();

  try {
    const avatarUrl = user.displayAvatarURL({ extension: "png", size: 512 });
    const avatarImg = await loadImage(avatarUrl);
    ctx.drawImage(avatarImg, cageCx - cageW / 2, archTopY, cageW, bottomY - archTopY);
  } catch {
    ctx.fillStyle = "#1e1b2e";
    ctx.fillRect(cageCx - cageW / 2, archTopY, cageW, bottomY - archTopY);
  }

  // Slight warm tint over avatar
  ctx.fillStyle = "rgba(250, 204, 21, 0.08)";
  ctx.fillRect(cageCx - cageW / 2, archTopY, cageW, bottomY - archTopY);
  ctx.restore();

  // Vertical golden cage bars
  const barCount = 7;
  for (let i = 1; i < barCount; i++) {
    const bx = cageCx - cageW / 2 + (cageW / barCount) * i;
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx, archTopY + 6);
    ctx.lineTo(bx, bottomY);
    ctx.stroke();
  }

  // Horizontal crossbars
  [archTopY + 95, archTopY + 185].forEach(hy => {
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cageCx - cageW / 2, hy);
    ctx.lineTo(cageCx + cageW / 2, hy);
    ctx.stroke();
  });

  // Outer golden cage frame & base
  cagePath(ctx, cageCx, cageTopY, cageW, cageH);
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = "#eab308";
  roundRect(ctx, cageCx - cageW / 2 - 4, bottomY - 8, cageW + 8, 12, 4);
  ctx.fill();
  ctx.restore();

  // Right info panel
  const panelX = 295;
  const panelY = 112;
  const panelW = width - panelX - 28;
  const panelH = 286;

  ctx.fillStyle = "#1a1423";
  roundRect(ctx, panelX, panelY, panelW, panelH, 16);
  ctx.fill();

  ctx.fillStyle = "#f472b6";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("NEWEST BIRDBRAIN IN RESIDENCE", panelX + 26, panelY + 38);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText(user.username.slice(0, 20), panelX + 26, panelY + 80);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "18px sans-serif";
  ctx.fillText("Grab a seed cup and think about what you did.", panelX + 26, panelY + 122);
  ctx.fillText("Hootie is watching from the rafters!", panelX + 26, panelY + 148);

  // Inner sentence box
  const boxX = panelX + 22;
  const boxY = panelY + 174;
  const boxW = panelW - 44;
  const boxH = 88;

  ctx.fillStyle = "#261833";
  roundRect(ctx, boxX, boxY, boxW, boxH, 12);
  ctx.fill();

  const sentenceLabel = minutes > 0
    ? `SENTENCE: ${minutes} MINUTE${minutes === 1 ? "" : "S"} IN THE COOP`
    : "SENTENCE: INDEFINITE TIME IN THE COOP";

  ctx.fillStyle = "#facc15";
  ctx.font = "bold 17px sans-serif";
  ctx.fillText(sentenceLabel, boxX + 20, boxY + 35);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "16px sans-serif";
  const shortReason = reason.length > 44 ? `${reason.slice(0, 41)}...` : reason;
  ctx.fillText(`REASON: ${shortReason}`, boxX + 20, boxY + 65);

  const buffer = canvas.toBuffer("image/png");
  return new AttachmentBuilder(buffer, { name: "naughty-nest.png" });
}

async function releaseMemberFromJail(guild, record, releasedBy = "Timer Expired") {
  db.prepare(`UPDATE nest_jail SET active = 0 WHERE id = ?`).run(record.id);

  const member = await guild.members.fetch(record.user_id).catch(() => null);
  if (!member) return false;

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

  return true;
}

async function checkExpiredJailSentences(client) {
  const nowIso = new Date().toISOString();
  const expired = db.prepare(`
    SELECT * FROM nest_jail
    WHERE active = 1 AND release_at IS NOT NULL AND release_at <= ?
  `).all(nowIso);

  for (const record of expired) {
    const guild = client.guilds.cache.get(record.guild_id);
    if (!guild) {
      db.prepare(`UPDATE nest_jail SET active = 0 WHERE id = ?`).run(record.id);
      continue;
    }

    const released = await releaseMemberFromJail(guild, record, "Sentence Completed");
    const jailChannel = findJailChannel(guild);
    if (released && jailChannel) {
      await jailChannel.send({
        embeds: [
          makeEmbed(
            "🕊️ FREEDOM UNLOCKED!",
            `<@${record.user_id}> has served their sentence in **The Naughty Nest** and had their roles restored.`,
            COLORS.charcoal
          )
        ]
      }).catch(() => {});
    }
  }
}

function startJailScheduler(client) {
  checkExpiredJailSentences(client).catch(() => {});
  setInterval(() => {
    checkExpiredJailSentences(client).catch(err => console.error("Jail scheduler error:", err));
  }, 30 * 1000);
}

async function handleJailCommand(interaction) {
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

    db.prepare(`UPDATE nest_jail SET active = 0 WHERE guild_id = ? AND user_id = ? AND active = 1`).run(guild.id, targetUser.id);

    const releaseAt = minutes > 0 ? new Date(Date.now() + minutes * 60 * 1000).toISOString() : null;

    db.prepare(`
      INSERT INTO nest_jail (guild_id, user_id, jailed_by, reason, release_at, saved_roles_json, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(guild.id, targetUser.id, interaction.user.id, reason, releaseAt, JSON.stringify(savedRoleIds));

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

    // Public announcement embed for #general-chat & command channel
    const publicNoticeEmbed = makeEmbed(
      "🚨 SENT TO THE NAUGHTY NEST!",
      `Hootie swooped down and hauled <@${targetUser.id}> off to ${jailMention}!\n\n` +
      `**Sentence:** ${durationText}\n` +
      `**Why they're in the coop:** ${reason}\n` +
      `**Freedom unlocks:** ${freedomText}`,
      COLORS.crimson
    ).setThumbnail(targetUser.displayAvatarURL({ extension: "png", size: 256 }));

    // Full birdcage welcome card for #the-naughty-nest
    const welcomeEmbed = makeEmbed(
      "🪶 WELCOME TO THE NAUGHTY NEST!",
      `Pull up a perch, <@${targetUser.id}>! You're stuck in the coop for ${durationText}.\n\n` +
      `**Why you're here:** ${reason}\n` +
      `**Freedom unlocks:** ${freedomText}`,
      COLORS.crimson
    ).setImage("attachment://naughty-nest.png");

    // 1. Reply in the channel where /jail lock was run
    if (jailChannel && interaction.channelId === jailChannel.id) {
      const cardAttachment = await renderNaughtyNestCard(targetUser, minutes, reason);
      await interaction.editReply({ embeds: [welcomeEmbed], files: [cardAttachment] });
    } else {
      await interaction.editReply({ embeds: [publicNoticeEmbed] });

      // Post the full birdcage welcome card inside #the-naughty-nest
      if (jailChannel) {
        const cardAttachment = await renderNaughtyNestCard(targetUser, minutes, reason);
        await jailChannel.send({
          content: `<@${targetUser.id}>`,
          embeds: [welcomeEmbed],
          files: [cardAttachment]
        }).catch(() => {});
      }
    }

    // 2. Also post the public notice in #general-chat if /jail lock was run from a different channel
    if (generalChannel && generalChannel.id !== interaction.channelId && generalChannel.id !== jailChannel?.id) {
      await generalChannel.send({ embeds: [publicNoticeEmbed] }).catch(() => {});
    }

    return;
  }

  if (subcommand === "release") {
    const targetUser = interaction.options.getUser("member", true);
    const activeRecord = db.prepare(`
      SELECT * FROM nest_jail WHERE guild_id = ? AND user_id = ? AND active = 1 ORDER BY id DESC LIMIT 1
    `).get(guild.id, targetUser.id);

    if (!activeRecord) {
      const member = await guild.members.fetch(targetUser.id).catch(() => null);
      const jailRole = findJailRole(guild);
      if (member && jailRole && member.roles.cache.has(jailRole.id)) {
        await member.roles.remove(jailRole.id, `Released by ${interaction.user.username}`).catch(() => {});
        await interaction.reply({
          embeds: [
            makeEmbed(
              "🕊️ RELEASED FROM THE NAUGHTY NEST",
              `Removed **${jailRole.name}** from <@${targetUser.id}>.`,
              COLORS.charcoal
            )
          ]
        });
        return;
      }

      await interaction.reply({
        content: `<@${targetUser.id}> does not have an active Naughty Nest sentence.`,
        ephemeral: true
      });
      return;
    }

    await releaseMemberFromJail(guild, activeRecord, interaction.user.username);

    await interaction.reply({
      embeds: [
        makeEmbed(
          "🕊️ FREEDOM UNLOCKED!",
          `<@${targetUser.id}> has been released from **The Naughty Nest** by <@${interaction.user.id}> and their previous roles have been restored.`,
          COLORS.charcoal
        )
      ]
    });
  }
}

module.exports = {
  handleJailCommand,
  startJailScheduler,
  checkExpiredJailSentences
};
