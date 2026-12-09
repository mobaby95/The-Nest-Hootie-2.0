const { PermissionFlagsBits } = require("discord.js");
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

function formatDuration(minutes) {
  if (!minutes || minutes <= 0) return "Indefinite (until released by staff)";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem ? `${hours}h ${rem}m` : `${hours} hour${hours === 1 ? "" : "s"}`;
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
            "🕊️ SENTENCE COMPLETE — RELEASED",
            `<@${record.user_id}> has served their time in **The Naughty Nest** and had their roles restored.`,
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
            "Nobody is currently serving a sentence in **The Naughty Nest**.",
            COLORS.charcoal
          )
        ]
      });
      return;
    }

    const lines = activeRows.map(r => {
      const releaseText = r.release_at
        ? `releases <t:${Math.floor(new Date(r.release_at).getTime() / 1000)}:R>`
        : "indefinite";
      return `• <@${r.user_id}> — *${r.reason}* (${releaseText})`;
    }).join("\n");

    await interaction.reply({
      embeds: [
        makeEmbed("⛓️ CURRENTLY IN THE NAUGHTY NEST", lines, COLORS.burgundy)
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
        content: "Could not find a jail role. Make sure you have a role with `Naughty` or `Jail` in its name (and Hootie's role is above it).",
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

    const releaseLine = releaseAt
      ? `<t:${Math.floor(new Date(releaseAt).getTime() / 1000)}:R> (${formatDuration(minutes)})`
      : formatDuration(0);

    const embed = makeEmbed(
      "⛓️ SENT TO THE NAUGHTY NEST",
      `<@${targetUser.id}> has been placed in **The Naughty Nest** by <@${interaction.user.id}>.\n\n` +
      `**Reason:** ${reason}\n` +
      `**Release:** ${releaseLine}`,
      COLORS.crimson
    );

    await interaction.reply({ embeds: [embed] });

    const jailChannel = findJailChannel(guild);
    if (jailChannel && jailChannel.id !== interaction.channelId) {
      await jailChannel.send({ content: `<@${targetUser.id}>`, embeds: [embed] }).catch(() => {});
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
          "🕊️ RELEASED FROM THE NAUGHTY NEST",
          `<@${targetUser.id}> has been released by <@${interaction.user.id}> and their previous roles have been restored.`,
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
