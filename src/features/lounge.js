const db = require("../../database");
const { COLORS } = require("../config/constants");
const { makeEmbed, localDate, getTimezone, randomItem } = require("../utils/embeds");
const { recordArcadeGame } = require("./arcade");

const LOUNGE_TOPICS = [
  "What is an album, book, or film you revisit whenever you want to feel grounded?",
  "What is a small, underrated luxury in everyday life that you refuse to give up?",
  "If you could host a dinner party with any three people (living, historical, or fictional), who's at the table?",
  "What is a harmless hill you will gladly die on?",
  "What is the best piece of practical advice someone has ever given you?",
  "What is a city, neighborhood, or quiet spot you've visited that stayed with you?",
  "What hobby or creative outlet helps you unplug after a long week?",
  "What is a meal you know how to cook well—or one you're determined to master next?",
  "What is a song that immediately puts you in a good headspace?",
  "What is something you've changed your mind about over the last few years?"
];

async function handleLoungeCommand(interaction) {
  const subcommand = interaction.options.getSubcommand();
  const guildId = interaction.guildId;
  const userId = interaction.user.id;

  if (subcommand === "cheers") {
    const recipient = interaction.options.getUser("member", true);
    const reason = interaction.options.getString("reason", true).trim();

    if (recipient.bot || recipient.id === userId) {
      await interaction.reply({
        content: "Raise a glass to another server member rather than yourself or a bot.",
        ephemeral: true
      });
      return;
    }

    const today = localDate(getTimezone(userId));
    const alreadySent = db.prepare(`
      SELECT id FROM lounge_cheers WHERE guild_id = ? AND from_user_id = ? AND cheers_date = ?
    `).get(guildId, userId, today);

    if (alreadySent) {
      await interaction.reply({
        content: "You've already sent today's cheers—come back tomorrow to toast another member.",
        ephemeral: true
      });
      return;
    }

    db.prepare(`
      INSERT INTO lounge_cheers (guild_id, from_user_id, to_user_id, reason, cheers_date)
      VALUES (?, ?, ?, ?, ?)
    `).run(guildId, userId, recipient.id, reason, today);

    recordArcadeGame(recipient.id, "lounge_cheers", 10, `Cheers from ${interaction.user.username}`);

    await interaction.reply({
      content: `<@${recipient.id}>`,
      embeds: [
        makeEmbed(
          "🥂 THE HOLLOW LOUNGE — CHEERS",
          `<@${userId}> raised a glass to <@${recipient.id}>:\n\n> *"${reason}"*\n\n✨ **+10 Hollow Coins** awarded to **${recipient.username}**.`,
          COLORS.burgundy
        )
      ]
    });
    return;
  }

  if (subcommand === "topic") {
    const topic = randomItem(LOUNGE_TOPICS);
    await interaction.reply({
      embeds: [
        makeEmbed(
          "🕯️ THE HOLLOW LOUNGE — TABLE TOPIC",
          `> **${topic}**\n\nDrop your thoughts below—and if you haven't watered our server Christmas Tree today, head to \`#hollow-tree\` and run \`/tree answer\`.`,
          COLORS.charcoal
        )
      ]
    });
    return;
  }

  if (subcommand === "spotlight") {
    const recent = db.prepare(`
      SELECT from_user_id, to_user_id, reason
      FROM lounge_cheers
      WHERE guild_id = ?
      ORDER BY id DESC
      LIMIT 5
    `).all(guildId);

    const lines = recent.length
      ? recent.map(r => `• <@${r.from_user_id}> → <@${r.to_user_id}>: *"${r.reason}"*`).join("\n")
      : "No toasts yet—use `/lounge cheers` to recognize someone in the server.";

    await interaction.reply({
      embeds: [
        makeEmbed("🥂 RECENT COMMUNITY CHEERS", lines, COLORS.burgundy)
      ]
    });
  }
}

module.exports = { handleLoungeCommand };
