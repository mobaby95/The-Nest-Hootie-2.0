const { PermissionFlagsBits } = require("discord.js");
const db = require("../../database");
const { COLORS } = require("../config/constants");
const { makeEmbed } = require("../utils/embeds");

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

  if (fresh.repeat) {
    const nextRun = new Date(Date.now() + fresh.interval_minutes * 60 * 1000).toISOString();
    db.prepare(`UPDATE nest_reminders SET next_run_at = ? WHERE id = ?`).run(nextRun, fresh.id);
    scheduleReminderTimer(client, { ...fresh, next_run_at: nextRun });
  } else {
    db.prepare(`UPDATE nest_reminders SET active = 0 WHERE id = ?`).run(fresh.id);
  }

  const channel = await client.channels.fetch(fresh.channel_id).catch(() => null);
  if (!channel || !channel.isTextBased()) return;

  const embed = makeEmbed(
    fresh.title || "🕯️ NEST REMINDER",
    `${fresh.message}\n\n` +
    (fresh.repeat
      ? `*Repeats every **${formatDuration(fresh.interval_minutes)}** · Reminder #${fresh.id}*`
      : `*One-time reminder · Reminder #${fresh.id}*`),
    COLORS.gold || 0xc5a059
  );

  await channel.send({
    content: fresh.mention_target || undefined,
    embeds: [embed],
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
    await interaction.reply({ content: "Reminders can only be managed inside the server.", ephemeral: true });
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

  if (sub === "set") {
    const channel = interaction.options.getChannel("channel") || interaction.channel;
    const durationVal = interaction.options.getInteger("duration", true);
    const unit = interaction.options.getString("unit") || "minutes";
    const message = interaction.options.getString("message", true).trim();
    const title = (interaction.options.getString("title") || "🕯️ NEST REMINDER").trim();
    const repeat = interaction.options.getBoolean("repeat") ?? true;
    const mentionTarget = resolveMentionString(interaction);

    if (!channel || !channel.isTextBased()) {
      await interaction.reply({ content: "Please choose a valid text channel.", ephemeral: true });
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

    const unixNext = Math.floor(new Date(nextRunAt).getTime() / 1000);
    await interaction.reply({
      embeds: [
        makeEmbed(
          `⏳ REMINDER #${newId} SCHEDULED`,
          `**Channel:** <#${channel.id}>\n` +
          `**Duration:** Every **${formatDuration(intervalMinutes)}** (${repeat ? "Recurring" : "One-time"})\n` +
          `**Next Alert:** <t:${unixNext}:R> (<t:${unixNext}:t>)\n` +
          (mentionTarget ? `**Pings:** ${mentionTarget}\n` : "") +
          `**Message:** ${message}\n\n` +
          `Use \`/reminder duration id:${newId}\` anytime to change how often it alerts.`,
          COLORS.gold || 0xc5a059
        )
      ],
      ephemeral: true
    });
    return;
  }

  if (sub === "duration") {
    const id = interaction.options.getInteger("id", true);
    const durationVal = interaction.options.getInteger("duration", true);
    const unit = interaction.options.getString("unit") || "minutes";
    const resetNow = interaction.options.getBoolean("reset_timer") ?? true;

    const existing = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND guild_id = ?`).get(id, guildId);
    if (!existing) {
      await interaction.reply({ content: `Could not find Reminder **#${id}** in this server.`, ephemeral: true });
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

    const unixNext = Math.floor(new Date(nextRunAt).getTime() / 1000);
    await interaction.reply({
      embeds: [
        makeEmbed(
          `🕰️ REMINDER #${id} DURATION UPDATED`,
          `**New Duration:** **${formatDuration(newIntervalMinutes)}** (was ${formatDuration(existing.interval_minutes)})\n` +
          `**Channel:** <#${updated.channel_id}>\n` +
          `**Next Alert:** <t:${unixNext}:R> (<t:${unixNext}:t>)`,
          COLORS.gold || 0xc5a059
        )
      ],
      ephemeral: true
    });
    return;
  }

  if (sub === "list") {
    const rows = db.prepare(`SELECT * FROM nest_reminders WHERE guild_id = ? ORDER BY id ASC`).all(guildId);
    if (!rows.length) {
      await interaction.reply({
        embeds: [makeEmbed("🕯️ SERVER REMINDERS", "No reminders have been set yet. Use `/reminder set` to create one.", COLORS.charcoal)],
        ephemeral: true
      });
      return;
    }

    const lines = rows.map(r => {
      const statusIcon = r.active ? "🟢" : "⏸️";
      const unixNext = Math.floor(new Date(r.next_run_at).getTime() / 1000);
      const timing = r.active ? `next <t:${unixNext}:R>` : "paused";
      const preview = r.message.length > 55 ? `${r.message.slice(0, 52)}...` : r.message;
      return `${statusIcon} **#${r.id}** — <#${r.channel_id}> · Every **${formatDuration(r.interval_minutes)}** (${timing})\n> ${preview}`;
    }).join("\n\n");

    await interaction.reply({
      embeds: [makeEmbed("🕯️ CONFIGURED SERVER REMINDERS", lines, COLORS.burgundy)],
      ephemeral: true
    });
    return;
  }

  if (sub === "toggle") {
    const id = interaction.options.getInteger("id", true);
    const existing = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND guild_id = ?`).get(id, guildId);
    if (!existing) {
      await interaction.reply({ content: `Could not find Reminder **#${id}**.`, ephemeral: true });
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
        content: `🟢 Reminder **#${id}** resumed! Next alert <t:${unixNext}:R>.`,
        ephemeral: true
      });
    } else {
      clearReminderTimer(id);
      await interaction.reply({
        content: `⏸️ Reminder **#${id}** paused.`,
        ephemeral: true
      });
    }
    return;
  }

  if (sub === "test") {
    const id = interaction.options.getInteger("id", true);
    const existing = db.prepare(`SELECT * FROM nest_reminders WHERE id = ? AND guild_id = ?`).get(id, guildId);
    if (!existing) {
      await interaction.reply({ content: `Could not find Reminder **#${id}**.`, ephemeral: true });
      return;
    }

    const channel = await interaction.guild.channels.fetch(existing.channel_id).catch(() => null);
    if (!channel || !channel.isTextBased()) {
      await interaction.reply({ content: "Target channel no longer exists.", ephemeral: true });
      return;
    }

    const embed = makeEmbed(
      existing.title || "🕯️ NEST REMINDER",
      `${existing.message}\n\n*Preview alert · Repeats every **${formatDuration(existing.interval_minutes)}** · Reminder #${existing.id}*`,
      COLORS.gold || 0xc5a059
    );

    await channel.send({
      content: existing.mention_target || undefined,
      embeds: [embed],
      allowedMentions: { parse: ["users", "roles", "everyone"] }
    });

    await interaction.reply({ content: `✅ Sent a test alert for Reminder **#${id}** in <#${channel.id}>.`, ephemeral: true });
    return;
  }

  if (sub === "delete") {
    const id = interaction.options.getInteger("id", true);
    clearReminderTimer(id);
    const res = db.prepare(`DELETE FROM nest_reminders WHERE id = ? AND guild_id = ?`).run(id, guildId);
    if (!res.changes) {
      await interaction.reply({ content: `Could not find Reminder **#${id}**.`, ephemeral: true });
      return;
    }
    await interaction.reply({ content: `🗑️ Deleted Reminder **#${id}**.`, ephemeral: true });
  }
}

module.exports = {
  handleReminderCommand,
  startReminderScheduler
};
