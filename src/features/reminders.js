const { PermissionFlagsBits } = require("discord.js");
const db = require("../../database");
const { COLORS } = require("../config/constants");
const { makeEmbed } = require("../utils/embeds");
const { renderReminderCard } = require("../../reminderRenderer");

db.exec(`
  CREATE TABLE IF NOT EXISTS nest_reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    created_by TEXT NOT NULL,
    title TEXT DEFAULT '🕯️ Nest Reminder',
    message TEXT NOT NULL,
    mention_target TEXT DEFAULT '',
    interval_minutes INTEGER NOT NULL,
    repeat INTEGER DEFAULT 1,
    next_run_at TEXT NOT NULL,
    active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

let reminderSchedulerStarted = false;
let activeClient = null;
const pendingReminderTimers = new Map();

function formatDuration(minutes) {
  const mins = Number(minutes);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"}`;
  if (mins % 1440 === 0) {
    const days = mins / 1440;
    return `${days} day${days === 1 ? "" : "s"}`;
  }
  if (mins % 60 === 0) {
    const hours = mins / 60;
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

async function resolveMentionsForCard(guild, client, rawText) {
  if (!rawText) return "";
  let resolved = String(rawText);

  // Replace user mentions <@123456> or <@!123456> with @DisplayName
  const userMatches = [...resolved.matchAll(/<@!?(\d+)>/g)];
  for (const match of userMatches) {
    const fullTag = match[0];
    const userId = match[1];
    let name = null;

    if (guild) {
      const member = await guild.members.fetch(userId).catch(() => null);
      name = member?.displayName || member?.user?.username;
    }
    if (!name && client) {
      const user = await client.users.fetch(userId).catch(() => null);
      name = user?.username;
    }

    resolved = resolved.replace(fullTag, name ? `@${name}` : "@Member");
  }

  // Replace role mentions <@&123456> with @RoleName
  const roleMatches = [...resolved.matchAll(/<@&(\d+)>/g)];
  for (const match of roleMatches) {
    const fullTag = match[0];
    const roleId = match[1];
    const role = guild?.roles?.cache?.get(roleId) || await guild?.roles?.fetch(roleId).catch(() => null);
    resolved = resolved.replace(fullTag, role ? `@${role.name}` : "@Role");
  }

  // Replace channel mentions <#123456> with #channel-name
  const chanMatches = [...resolved.matchAll(/<#(\d+)>/g)];
  for (const match of chanMatches) {
    const fullTag = match[0];
    const chanId = match[1];
    const chan = guild?.channels?.cache?.get(chanId) || await client?.channels?.fetch(chanId).catch(() => null);
    resolved = resolved.replace(fullTag, chan?.name ? `#${chan.name}` : "#channel");
  }

  return resolved;
}

function clearReminderTimer(id) {
  if (pendingReminderTimers.has(id)) {
    clearTimeout(pendingReminderTimers.get(id));
    pendingReminderTimers.delete(id);
  }
}

async function fireReminder(client, reminder) {
  clearReminderTimer(reminder.id);

  const fresh = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND active = 1`).get(reminder.id);
  if (!fresh) return;

  const dueMs = new Date(fresh.next_run_at).getTime();
  if (dueMs - Date.now() > 2000) {
    scheduleReminderTimer(client, fresh);
    return;
  }

  let nextRun = fresh.next_run_at;
  if (fresh.repeat) {
    nextRun = new Date(Date.now() + fresh.interval_minutes * 60 * 1000).toISOString();
    db.prepare(`UPDATE nest_reminders SET next_run_at = ? WHERE id = ?`).run(nextRun, fresh.id);
    scheduleReminderTimer(client, { ...fresh, next_run_at: nextRun });
  } else {
    db.prepare(`UPDATE nest_reminders SET active = 0 WHERE id = ?`).run(fresh.id);
  }

  const channel = await client.channels.fetch(fresh.channel_id).catch(() => null);
  if (!channel || !channel.isTextBased()) return;

  const cardMessage = await resolveMentionsForCard(channel.guild, client, fresh.message);
  const cardTarget = await resolveMentionsForCard(channel.guild, client, fresh.mention_target);

  const card = await renderReminderCard({
    id: fresh.id,
    title: fresh.title || "NEST REMINDER",
    message: cardMessage,
    pingLabel: cardTarget || "None",
    durationLabel: formatDuration(fresh.interval_minutes),
    channelName: channel.name || "channel",
    nextRunAt: nextRun,
    repeat: Boolean(fresh.repeat),
    isAlert: true
  });

  const unixNext = Math.floor(new Date(nextRun).getTime() / 1000);
  const footerLine = fresh.repeat
    ? `🔄 Repeats every **${formatDuration(fresh.interval_minutes)}** · Next alert <t:${unixNext}:R> (<t:${unixNext}:f>)`
    : `✅ One-time reminder completed · Reminder #${fresh.id}`;

  const embed = makeEmbed(
    fresh.title || "🕯️ NEST REMINDER ALERT",
    `> **${fresh.message}**\n\n${footerLine}`,
    COLORS.crimson || 0x991b1b
  ).setImage(`attachment://${card.fileName}`);

  await channel.send({
    content: fresh.mention_target || undefined,
    embeds: [embed],
    files: [card.attachment],
    allowedMentions: { parse: ["users", "roles", "everyone"] }
  }).catch(err => console.error(`Failed to send reminder #${fresh.id}:`, err));
}

function scheduleReminderTimer(client, reminder) {
  if (!client || !reminder || !reminder.active || !reminder.next_run_at) return;
  clearReminderTimer(reminder.id);

  const delayMs = Math.max(500, new Date(reminder.next_run_at).getTime() - Date.now());
  if (delayMs > 24 * 24 * 60 * 60 * 1000) return;

  const timer = setTimeout(() => {
    fireReminder(client, reminder).catch(err => console.error("Reminder timer error:", err));
  }, delayMs);

  pendingReminderTimers.set(reminder.id, timer);
}

async function checkDueReminders(client) {
  const c = client || activeClient;
  if (!c) return;

  const nowIso = new Date().toISOString();
  const dueList = db.prepare(`
    SELECT * FROM nest_reminders
    WHERE active = 1 AND next_run_at <= ?
  `).all(nowIso);

  for (const rem of dueList) {
    await fireReminder(c, rem);
  }
}

function startReminderScheduler(client) {
  if (client) activeClient = client;
  if (reminderSchedulerStarted) return;
  reminderSchedulerStarted = true;

  const activeRows = db.prepare(`SELECT * FROM nest_reminders WHERE active = 1`).all();
  for (const rem of activeRows) {
    scheduleReminderTimer(activeClient, rem);
  }

  checkDueReminders(activeClient).catch(() => {});
  setInterval(() => {
    checkDueReminders(activeClient).catch(err => console.error("Reminder sweep error:", err));
  }, 15 * 1000);
}

function resolveMentionString(interaction) {
  const pingRole = interaction.options.getRole("ping_role");
  const pingUser = interaction.options.getUser("ping_user");
  const pingEveryone = interaction.options.getString("ping_everyone");

  const parts = [];
  if (pingEveryone === "everyone") parts.push("@everyone");
  if (pingEveryone === "here") parts.push("@here");
  if (pingRole) parts.push(`<@&${pingRole.id}>`);
  if (pingUser) parts.push(`<@${pingUser.id}>`);
  return parts.join(" ");
}

async function handleReminderCommand(interaction) {
  if (interaction.client) {
    startReminderScheduler(interaction.client);
  }

  if (!interaction.guildId) {
    await interaction.reply({ content: "Reminders can only be managed inside the server." });
    return;
  }

  const hasPerm =
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers);

  if (!hasPerm) {
    await interaction.reply({
      content: "Only staff with **Manage Server**, **Manage Channels**, or **Moderate Members** permission can manage reminders.",
      ephemeral: true
    });
    return;
  }

  const sub = interaction.options.getSubcommand();
  const guildId = interaction.guildId;

  // 1. SET REMINDER
  if (sub === "set") {
    await interaction.deferReply();

    const channel = interaction.options.getChannel("channel") || interaction.channel;
    const durationVal = interaction.options.getInteger("duration", true);
    const message = interaction.options.getString("message", true).trim();
    const unit = interaction.options.getString("unit") || "minutes";
    const title = (interaction.options.getString("title") || "🕯️ NEST REMINDER").trim();
    const repeat = interaction.options.getBoolean("repeat") ?? true;
    const mentionTarget = resolveMentionString(interaction);

    if (!channel || !channel.isTextBased()) {
      await interaction.editReply({ content: "Please choose a valid text channel." });
      return;
    }

    const multiplier = unit === "days" ? 1440 : unit === "hours" ? 60 : 1;
    const intervalMinutes = durationVal * multiplier;
    const nextRunAt = new Date(Date.now() + intervalMinutes * 60 * 1000).toISOString();

    const info = db.prepare(`
      INSERT INTO nest_reminders (
        guild_id, channel_id, created_by, title, message, mention_target, interval_minutes, repeat, next_run_at, active
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      guildId,
      channel.id,
      interaction.user.id,
      title,
      message,
      mentionTarget,
      intervalMinutes,
      repeat ? 1 : 0,
      nextRunAt
    );

    const newId = Number(info.lastInsertRowid);
    scheduleReminderTimer(interaction.client, {
      id: newId,
      guild_id: guildId,
      channel_id: channel.id,
      title,
      message,
      mention_target: mentionTarget,
      interval_minutes: intervalMinutes,
      repeat: repeat ? 1 : 0,
      next_run_at: nextRunAt,
      active: 1
    });

    const cardMessage = await resolveMentionsForCard(interaction.guild, interaction.client, message);
    const cardTarget = await resolveMentionsForCard(interaction.guild, interaction.client, mentionTarget);

    const card = await renderReminderCard({
      id: newId,
      title,
      message: cardMessage,
      pingLabel: cardTarget || "None",
      durationLabel: formatDuration(intervalMinutes),
      channelName: channel.name || "channel",
      nextRunAt,
      repeat,
      isAlert: false
    });

    const unixNext = Math.floor(new Date(nextRunAt).getTime() / 1000);
    const embed = makeEmbed(
      `⏳ REMINDER #${newId} — COUNTDOWN STARTED`,
      `> **${message}**\n\n` +
      `⏱️ **Countdown:** <t:${unixNext}:R> (<t:${unixNext}:f>)\n` +
      `📍 **Alert Channel:** <#${channel.id}>\n` +
      `🔁 **Schedule:** ${repeat ? `Repeats every **${formatDuration(intervalMinutes)}**` : `One-time (**${formatDuration(intervalMinutes)}**)`}` +
      (mentionTarget ? `\n🔔 **Pings:** ${mentionTarget}` : "") +
      `\n\n*Need to adjust the time? Run \`/reminder duration id:${newId}\` anytime.*`,
      COLORS.gold || 0xc5a059
    ).setImage(`attachment://${card.fileName}`);

    await interaction.editReply({
      embeds: [embed],
      files: [card.attachment]
    });
    return;
  }

  // 2. CHANGE DURATION
  if (sub === "duration") {
    await interaction.deferReply();

    const id = interaction.options.getInteger("id", true);
    const durationVal = interaction.options.getInteger("duration", true);
    const unit = interaction.options.getString("unit") || "minutes";
    const resetNow = interaction.options.getBoolean("reset_timer") ?? true;

    const existing = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND guild_id = ?`).get(id, guildId);
    if (!existing) {
      await interaction.editReply({ content: `Could not find Reminder **#${id}** in this server.` });
      return;
    }

    const multiplier = unit === "days" ? 1440 : unit === "hours" ? 60 : 1;
    const newIntervalMinutes = durationVal * multiplier;
    const nextRunAt = resetNow
      ? new Date(Date.now() + newIntervalMinutes * 60 * 1000).toISOString()
      : existing.next_run_at;

    db.prepare(`
      UPDATE nest_reminders
      SET interval_minutes = ?, next_run_at = ?, active = 1
      WHERE id = ? AND guild_id = ?
    `).run(newIntervalMinutes, nextRunAt, id, guildId);

    const updated = db.prepare(`SELECT * FROM nest_reminders WHERE id = ?`).get(id);
    scheduleReminderTimer(interaction.client, updated);

    const targetChannel = await interaction.guild.channels.fetch(updated.channel_id).catch(() => null);
    const cardMessage = await resolveMentionsForCard(interaction.guild, interaction.client, updated.message);
    const cardTarget = await resolveMentionsForCard(interaction.guild, interaction.client, updated.mention_target);

    const card = await renderReminderCard({
      id: updated.id,
      title: updated.title || "NEST REMINDER",
      message: cardMessage,
      pingLabel: cardTarget || "None",
      durationLabel: formatDuration(newIntervalMinutes),
      channelName: targetChannel?.name || "channel",
      nextRunAt,
      repeat: Boolean(updated.repeat),
      isAlert: false
    });

    const unixNext = Math.floor(new Date(nextRunAt).getTime() / 1000);
    const embed = makeEmbed(
      `🕰️ REMINDER #${id} — DURATION UPDATED`,
      `> **${updated.message}**\n\n` +
      `⏱️ **New Countdown:** <t:${unixNext}:R> (<t:${unixNext}:f>)\n` +
      `🔁 **New Duration:** **${formatDuration(newIntervalMinutes)}** (was ${formatDuration(existing.interval_minutes)})\n` +
      `📍 **Alert Channel:** <#${updated.channel_id}>`,
      COLORS.gold || 0xc5a059
    ).setImage(`attachment://${card.fileName}`);

    await interaction.editReply({
      embeds: [embed],
      files: [card.attachment]
    });
    return;
  }

  // 3. LIST ALL REMINDERS
  if (sub === "list") {
    const rows = db.prepare(`SELECT * FROM nest_reminders WHERE guild_id = ? ORDER BY id ASC`).all(guildId);
    if (!rows.length) {
      await interaction.reply({
        embeds: [makeEmbed("🕯️ SERVER REMINDERS", "No reminders have been set yet. Use `/reminder set` to create one.", COLORS.charcoal)]
      });
      return;
    }

    const lines = rows.map(r => {
      const statusIcon = r.active ? "🟢" : "⏸️";
      const unixNext = Math.floor(new Date(r.next_run_at).getTime() / 1000);
      const timing = r.active ? `triggers <t:${unixNext}:R> (<t:${unixNext}:f>)` : "paused";
      const mode = r.repeat ? `every **${formatDuration(r.interval_minutes)}**` : `one-time (**${formatDuration(r.interval_minutes)}**)`;
      return `${statusIcon} **#${r.id}** — <#${r.channel_id}> · ${mode} · ${timing}\n> ${r.message}`;
    }).join("\n\n");

    await interaction.reply({
      embeds: [makeEmbed("🕯️ ACTIVE SERVER COUNTDOWNS & REMINDERS", lines, COLORS.burgundy)]
    });
    return;
  }

  // 4. PAUSE / RESUME
  if (sub === "toggle") {
    const id = interaction.options.getInteger("id", true);
    const existing = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND guild_id = ?`).get(id, guildId);
    if (!existing) {
      await interaction.reply({ content: `Could not find Reminder **#${id}**.` });
      return;
    }

    const nextActive = existing.active ? 0 : 1;
    const nextRunAt = nextActive
      ? new Date(Date.now() + existing.interval_minutes * 60 * 1000).toISOString()
      : existing.next_run_at;

    db.prepare(`UPDATE nest_reminders SET active = ?, next_run_at = ? WHERE id = ?`).run(nextActive, nextRunAt, id);

    if (nextActive) {
      scheduleReminderTimer(interaction.client, { ...existing, active: 1, next_run_at: nextRunAt });
      const unixNext = Math.floor(new Date(nextRunAt).getTime() / 1000);
      await interaction.reply({
        content: `🟢 Reminder **#${id}** resumed! Countdown: <t:${unixNext}:R>.`
      });
    } else {
      clearReminderTimer(id);
      await interaction.reply({
        content: `⏸️ Reminder **#${id}** paused.`
      });
    }
    return;
  }

  // 5. TEST FIRE NOW
  if (sub === "test") {
    await interaction.deferReply();

    const id = interaction.options.getInteger("id", true);
    const existing = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND guild_id = ?`).get(id, guildId);
    if (!existing) {
      await interaction.editReply({ content: `Could not find Reminder **#${id}**.` });
      return;
    }

    const channel = await interaction.guild.channels.fetch(existing.channel_id).catch(() => null);
    if (!channel || !channel.isTextBased()) {
      await interaction.editReply({ content: "Target channel no longer exists." });
      return;
    }

    const cardMessage = await resolveMentionsForCard(interaction.guild, interaction.client, existing.message);
    const cardTarget = await resolveMentionsForCard(interaction.guild, interaction.client, existing.mention_target);

    const card = await renderReminderCard({
      id: existing.id,
      title: existing.title || "NEST REMINDER",
      message: cardMessage,
      pingLabel: cardTarget || "None",
      durationLabel: formatDuration(existing.interval_minutes),
      channelName: channel.name || "channel",
      nextRunAt: existing.next_run_at,
      repeat: Boolean(existing.repeat),
      isAlert: true
    });

    const unixNext = Math.floor(new Date(existing.next_run_at).getTime() / 1000);
    const embed = makeEmbed(
      existing.title || "🕯️ NEST REMINDER ALERT",
      `> **${existing.message}**\n\n⏱️ Scheduled alert: <t:${unixNext}:R> (<t:${unixNext}:f>)`,
      COLORS.crimson || 0x991b1b
    ).setImage(`attachment://${card.fileName}`);

    await channel.send({
      content: existing.mention_target || undefined,
      embeds: [embed],
      files: [card.attachment],
      allowedMentions: { parse: ["users", "roles", "everyone"] }
    });

    await interaction.editReply({ content: `✅ Sent a public alert preview for Reminder **#${id}** in <#${channel.id}>.` });
    return;
  }

  // 6. DELETE
  if (sub === "delete") {
    const id = interaction.options.getInteger("id", true);
    clearReminderTimer(id);
    const res = db.prepare(`DELETE FROM nest_reminders WHERE id = ? AND guild_id = ?`).run(id, guildId);
    if (!res.changes) {
      await interaction.reply({ content: `Could not find Reminder **#${id}**.` });
      return;
    }
    await interaction.reply({ content: `🗑️ Deleted Reminder **#${id}**.` });
  }
}

module.exports = {
  handleReminderCommand,
  startReminderScheduler
};
