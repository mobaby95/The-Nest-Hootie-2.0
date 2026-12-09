const { PermissionFlagsBits } = require("discord.js");
const db = require("../../database");
const { renderCommunityTreeCard } = require("../../treeRenderer");
const { COLORS } = require("../config/constants");
const { makeEmbed, localDate, getTimezone } = require("../utils/embeds");
const { recordArcadeGame } = require("./arcade");

const TREE_PROMPTS = [
  "What is your all-time favorite holiday drink, snack, or cozy winter treat?",
  "What is a small everyday ritual or comfort thing that instantly makes your day better?",
  "What is a holiday movie, winter episode, or comfort show you could rewatch every year?",
  "If you could teleport anywhere for a snowy or sunny holiday weekend, where are you going?",
  "What is a random skill or fun fact about you that most people here don't know yet?",
  "What is the best or funniest gift you've ever given or received?",
  "If you ran a tiny late-night winter cafe in the Hollow, what would your signature drink be?",
  "What song has been stuck in your head lately, or what's your ultimate cozy playlist vibe?",
  "What is one thing you're proud of yourself for getting through this year, big or small?",
  "What is your ideal snowy or rainy-day setup?",
  "What is a favorite winter or holiday memory from growing up?",
  "Early bird or night owl—and what's your favorite thing about that time of day?",
  "If you could adopt any mythical creature as a real-life roommate, what would it be and why?",
  "What is a hobby you've always wanted to try if time and money didn't matter?",
  "What kind of ornament or tree topper best matches your personality?",
  "If you could wrap up one positive wish for everyone in this server for the new year, what would it be?",
  "What is a simple comfort meal you always look forward to in December?",
  "Christmas Eve check-in: How are you spending tonight, and what's one thing you're grateful for this season?",
  "🎄 Merry Christmas! Share a favorite moment from this year or a cozy wish for the community!"
];

const ORNAMENT_PALETTE = ["crimson", "gold", "emerald", "sapphire", "plum", "pearl"];

let treeSchedulerInterval = null;

function isPastChristmasSeason() {
  const now = new Date();
  const seasonEnd = new Date(Date.UTC(now.getFullYear(), 11, 26, 8, 0, 0));
  return now > seasonEnd;
}

function getDaysUntilChristmas() {
  const now = new Date();
  const christmas = new Date(now.getFullYear(), 11, 25);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.ceil((christmas - startOfToday) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

function findTreeChannel(guild) {
  const envChanId = (process.env.TREE_CHANNEL_ID || "").trim();
  if (envChanId && guild.channels.cache.has(envChanId)) {
    return guild.channels.cache.get(envChanId);
  }
  return guild.channels.cache.find(c => {
    const n = c.name.toLowerCase();
    return c.isTextBased() && (n.includes("hollow-tree") || n.includes("christmas-tree"));
  }) || null;
}

function getOrCreateTree(guildId) {
  db.prepare(`
    INSERT OR IGNORE INTO community_tree (guild_id, tree_name, water_drops, level)
    VALUES (?, 'The Hollow Christmas Tree', 0, 1)
  `).run(guildId);
  return db.prepare(`SELECT * FROM community_tree WHERE guild_id = ?`).get(guildId);
}

function getNextPrompt(tree) {
  const now = new Date();
  if (now.getMonth() === 11 && now.getDate() === 25) {
    return { index: TREE_PROMPTS.length - 1, text: TREE_PROMPTS[TREE_PROMPTS.length - 1] };
  }
  const nextIndex = ((tree.active_prompt_id ?? -1) + 1) % (TREE_PROMPTS.length - 1);
  return { index: nextIndex, text: TREE_PROMPTS[nextIndex] };
}

async function postPromptToChannel(channel, guildId) {
  const tree = getOrCreateTree(guildId);
  const next = getNextPrompt(tree);
  const isChristmasDay = new Date().getMonth() === 11 && new Date().getDate() === 25;

  const title = isChristmasDay
    ? "🎅 MERRY CHRISTMAS — FINAL TREE WATERING"
    : "🎄 WATER THE CHRISTMAS TREE — QUESTION OF THE DAY";

  const embed = makeEmbed(
    title,
    `> **${next.text}**\n\n` +
    `💬 **Reply in this channel** (or use \`/tree answer\`) to share your answer, water **${tree.tree_name}** (+1 💧), and earn **+5 Hollow Coins**.`,
    COLORS.crimson
  );

  const msg = await channel.send({ embeds: [embed] });
  db.prepare(`
    UPDATE community_tree
    SET active_prompt_id = ?, active_message_id = ?, channel_id = ?, updated_at = CURRENT_TIMESTAMP
    WHERE guild_id = ?
  `).run(next.index, msg.id, channel.id, guildId);

  return msg;
}

function startTreeScheduler(client) {
  if (treeSchedulerInterval) clearInterval(treeSchedulerInterval);

  treeSchedulerInterval = setInterval(async () => {
    if (isPastChristmasSeason()) return;

    try {
      const trees = db.prepare(`
        SELECT * FROM community_tree WHERE channel_id IS NOT NULL
      `).all();

      for (const tree of trees) {
        const lastUpdated = tree.updated_at ? new Date(tree.updated_at + "Z").getTime() : 0;
        if (Date.now() - lastUpdated < 23.5 * 60 * 60 * 1000) continue;

        const channel = await client.channels.fetch(tree.channel_id).catch(() => null);
        if (!channel || !channel.isTextBased()) continue;

        await postPromptToChannel(channel, tree.guild_id);
      }
    } catch (err) {
      console.error("Christmas tree daily scheduler error:", err);
    }
  }, 30 * 60 * 1000);
}

async function waterTreeForUser(guild, user, answerText, promptText) {
  if (isPastChristmasSeason()) {
    return { ok: false, reason: "season_ended" };
  }

  const today = localDate(getTimezone(user.id));
  const existing = db.prepare(`
    SELECT id FROM tree_water_logs WHERE guild_id = ? AND user_id = ? AND watered_date = ?
  `).get(guild.id, user.id, today);

  if (existing) {
    return { ok: false, reason: "already_watered" };
  }

  const result = db.transaction(() => {
    const tree = getOrCreateTree(guild.id);
    db.prepare(`
      INSERT INTO tree_water_logs (guild_id, user_id, prompt_text, answer_text, watered_date)
      VALUES (?, ?, ?, ?, ?)
    `).run(guild.id, user.id, promptText, answerText, today);

    const totalCount = db.prepare(`
      SELECT COUNT(*) AS n FROM tree_water_logs WHERE guild_id = ?
    `).get(guild.id).n;

    const newDrops = Math.max((tree.water_drops || 0) + 1, totalCount);
    const newLevel = Math.floor(newDrops / 10) + 1;
    const leveledUp = newLevel > (tree.level || 1);

    db.prepare(`
      UPDATE community_tree
      SET water_drops = ?, level = ?, updated_at = CURRENT_TIMESTAMP
      WHERE guild_id = ?
    `).run(newDrops, newLevel, guild.id);

    recordArcadeGame(user.id, "tree_water", 5, "Watered the Community Christmas Tree");

    return {
      ok: true,
      newDrops,
      newLevel,
      leveledUp
    };
  })();

  return result;
}

async function handleTreeReplyInChat(message) {
  if (!message.guild || message.author.bot) return false;
  if (message.content?.startsWith("/")) return false;

  const tree = getOrCreateTree(message.guild.id);
  const detectedChannel = findTreeChannel(message.guild);
  const treeChannelId = tree.channel_id || detectedChannel?.id;

  const isReplyToPrompt =
    Boolean(message.reference?.messageId) &&
    Boolean(tree.active_message_id) &&
    message.reference.messageId === tree.active_message_id;

  const isMessageInTreeChannel =
    Boolean(treeChannelId) && message.channel.id === treeChannelId;

  if (!isReplyToPrompt && !isMessageInTreeChannel) {
    return false;
  }

  if (!tree.channel_id && isMessageInTreeChannel) {
    db.prepare(`UPDATE community_tree SET channel_id = ? WHERE guild_id = ?`).run(message.channel.id, message.guild.id);
  }

  if (isPastChristmasSeason()) {
    await message.reply({
      content: "✨ Our 2026 Christmas Tree event wrapped up on Christmas Day! Use `/tree view` anytime to admire our finished tree."
    }).catch(() => {});
    return true;
  }

  const answer = (message.content || "").trim();
  if (answer.length < 3) {
    return false;
  }

  const promptIndex = tree.active_prompt_id ?? 0;
  const promptText = TREE_PROMPTS[promptIndex] || TREE_PROMPTS[0];
  const res = await waterTreeForUser(message.guild, message.author, answer, promptText);

  if (!res.ok) {
    await message.react("💧").catch(() => {});
    return true;
  }

  await message.react("🎄").catch(() => {});
  let replyText =
    `💧 **${message.author.username}** watered **${tree.tree_name}**! ` +
    `(**${res.newDrops} Total Drops** • **Level ${res.newLevel}** • **+5 Hollow Coins**)`;

  if (res.leveledUp) {
    replyText += `\n🎉🎄 **OUR CHRISTMAS TREE GREW TO LEVEL ${res.newLevel}!** New ornaments and lights have appeared—run \`/tree view\` to see it.`;
  }

  await message.reply({ content: replyText }).catch(() => {});
  return true;
}

async function handleTreeCommand(interaction) {
  const subcommand = interaction.options.getSubcommand();
  const guildId = interaction.guildId;
  const tree = getOrCreateTree(guildId);

  if (subcommand === "view") {
    await interaction.deferReply();

    const rows = db.prepare(`
      SELECT user_id, COUNT(*) AS drops
      FROM tree_water_logs
      WHERE guild_id = ?
      GROUP BY user_id
      ORDER BY drops DESC
      LIMIT 5
    `).all(guildId);

    const totalLogged = db.prepare(`
      SELECT COUNT(*) AS n FROM tree_water_logs WHERE guild_id = ?
    `).get(guildId).n;

    if (totalLogged > (tree.water_drops || 0)) {
      tree.water_drops = totalLogged;
      tree.level = Math.floor(totalLogged / 10) + 1;
      db.prepare(`
        UPDATE community_tree SET water_drops = ?, level = ? WHERE guild_id = ?
      `).run(tree.water_drops, tree.level, guildId);
    }

    const topCaretakers = [];
    for (const r of rows) {
      const member = await interaction.guild.members.fetch(r.user_id).catch(() => null);
      const userObj = member?.user || await interaction.client.users.fetch(r.user_id).catch(() => null);
      const name = member?.displayName || userObj?.username || "Hollow Owl";
      topCaretakers.push({
        user_id: r.user_id,
        username: name,
        name,
        count: r.drops,
        drops: r.drops
      });
    }

    const ornamentColors = Array.from(
      { length: tree.water_drops },
      (_, idx) => ORNAMENT_PALETTE[idx % ORNAMENT_PALETTE.length]
    );

    const daysLeft = getDaysUntilChristmas();

    const card = await renderCommunityTreeCard({
      ...tree,
      treeName: tree.tree_name,
      tree_name: tree.tree_name,
      waterCount: tree.water_drops,
      water_drops: tree.water_drops,
      drops: tree.water_drops,
      totalDrops: tree.water_drops,
      totalWater: tree.water_drops,
      water: tree.water_drops,
      ornamentColors,
      ornaments: ornamentColors,
      daysUntilChristmas: daysLeft,
      daysLeft,
      daysRemaining: daysLeft,
      topCaretakers,
      topWaterers: topCaretakers,
      caretakers: topCaretakers,
      contributors: topCaretakers
    });

    const ended = isPastChristmasSeason();
    const activeQuestion = tree.active_prompt_id !== null
      ? TREE_PROMPTS[tree.active_prompt_id]
      : "No active prompt yet—use `/tree prompt` to post today's question!";

    const footerNote = ended
      ? "✨ *Our 2026 Community Christmas Tree is complete and preserved as a holiday keepsake.*"
      : `**Today's Question to Water the Tree:**\n> *${activeQuestion}*\n\nPost your answer in \`#hollow-tree\` or run \`/tree answer\` to add a drop & ornament.`;

    const embed = makeEmbed(
      `🎄 ${tree.tree_name} — Level ${card.stageInfo.stage}`,
      `**Current Stage:** ${card.stageInfo.name}\n` +
      `**Total Water Drops:** 💧 ${tree.water_drops}\n\n` +
      footerNote,
      COLORS.crimson
    ).setImage(`attachment://${card.fileName}`);

    await interaction.editReply({ embeds: [embed], files: [card.attachment] });
    return;
  }

  if (subcommand === "prompt") {
    if (isPastChristmasSeason()) {
      await interaction.reply({
        content: "✨ The 2026 Christmas Tree event ended on December 25! Run `/tree view` to see the final tree.",
        ephemeral: true
      });
      return;
    }

    const next = getNextPrompt(tree);
    const isChristmasDay = new Date().getMonth() === 11 && new Date().getDate() === 25;
    const title = isChristmasDay
      ? "🎅 MERRY CHRISTMAS — FINAL TREE WATERING"
      : "🎄 WATER THE CHRISTMAS TREE — QUESTION OF THE DAY";

    const embed = makeEmbed(
      title,
      `> **${next.text}**\n\n` +
      `💬 **Reply in this channel** (or use \`/tree answer\`) to share your answer, water **${tree.tree_name}** (+1 💧), and earn **+5 Hollow Coins**.`,
      COLORS.crimson
    );

    const msg = await interaction.reply({ embeds: [embed], fetchReply: true });
    db.prepare(`
      UPDATE community_tree
      SET active_prompt_id = ?, active_message_id = ?, channel_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE guild_id = ?
    `).run(next.index, msg.id, interaction.channelId, guildId);
    return;
  }

  if (subcommand === "answer") {
    if (isPastChristmasSeason()) {
      await interaction.reply({
        content: "✨ The 2026 Christmas Tree event wrapped up on December 25! Run `/tree view` to view our completed tree.",
        ephemeral: true
      });
      return;
    }

    const response = interaction.options.getString("response", true).trim();
    const promptIndex = tree.active_prompt_id ?? 0;
    const promptText = TREE_PROMPTS[promptIndex];

    const res = await waterTreeForUser(interaction.guild, interaction.user, response, promptText);
    if (!res.ok) {
      await interaction.reply({
        content: "💧 You've already watered the Christmas Tree today! Come back tomorrow for the next question.",
        ephemeral: true
      });
      return;
    }

    let desc =
      `**Question:** *${promptText}*\n` +
      `**${interaction.user.username}'s Answer:** ${response}\n\n` +
      `💧 **+1 Water Drop** (**${res.newDrops} total** • **Level ${res.newLevel}**) • ✨ **+5 Hollow Coins**`;

    if (res.leveledUp) {
      desc += `\n\n🎉🎄 **LEVEL UP!** **${tree.tree_name}** reached **Level ${res.newLevel}**!`;
    }

    await interaction.reply({
      embeds: [makeEmbed("🎄 THE CHRISTMAS TREE WAS WATERED", desc, COLORS.crimson)]
    });
    return;
  }

  if (subcommand === "rename") {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: "Only members with Manage Server permission can rename the tree.", ephemeral: true });
      return;
    }
    const newName = interaction.options.getString("name", true).trim().slice(0, 40);
    db.prepare(`UPDATE community_tree SET tree_name = ? WHERE guild_id = ?`).run(newName, guildId);
    await interaction.reply({ content: `🎄 The community Christmas tree is now named **${newName}**.` });
  }
}

module.exports = {
  startTreeScheduler,
  handleTreeReplyInChat,
  handleTreeCommand
};
