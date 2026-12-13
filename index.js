require("dotenv").config();
const { Client, GatewayIntentBits, REST, Routes } = require("discord.js");
const db = require("./database");
const { commands } = require("./commands");
const { COLORS } = require("./src/config/constants");
const { makeEmbed } = require("./src/utils/embeds");

const {
  trySpeedCatchInChat,
  restoreCreatureSpawns,
  handleCreatureCommand
} = require("./src/features/creatures");

const {
  startTreeScheduler,
  handleTreeReplyInChat,
  handleTreeCommand
} = require("./src/features/tree");

const { handleLoungeCommand } = require("./src/features/lounge");

const {
  handleWellnessCommand,
  handleWellnessHistoryButton
} = require("./src/features/wellness");
const { handleArcadeCommand, handleArcadeChatInput, handleLeaderboardCommand } = require("./src/features/arcade");
const { handleJailCommand, restoreJailTimers } = require("./src/features/jail");
const { handleReminderCommand, startReminderScheduler } = require("./src/features/reminders");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
  ]
});

client.once("ready", async () => {
  console.log(`🦉 Hootie 2.0 is awake as ${client.user.tag}`);

  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  try {
    if (process.env.GUILD_ID) {
      await rest.put(
        Routes.applicationGuildCommands(client.user.id, process.env.GUILD_ID),
        { body: commands }
      );
      console.log(`✅ Registered ${commands.length} guild slash commands`);
    } else {
      await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
      console.log(`✅ Registered ${commands.length} global slash commands`);
    }
  } catch (err) {
    console.error("Failed to register slash commands:", err);
  }

  restoreCreatureSpawns(client);
  startTreeScheduler(client);
  if (typeof restoreJailTimers === "function") restoreJailTimers(client);
  startReminderScheduler(client);
});

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;

  try {
    const caught = await trySpeedCatchInChat(message);
    if (caught) return;

    const watered = await handleTreeReplyInChat(message);
    if (watered) return;

    if (typeof handleArcadeChatInput === "function") {
      await handleArcadeChatInput(message);
    }
  } catch (err) {
    console.error("messageCreate handler error:", err);
  }
});

client.on("interactionCreate", async interaction => {
  if (interaction.isAutocomplete()) {
    const focused = interaction.options.getFocused(true);
    if (focused.name === "creature" || focused.name === "offer" || focused.name === "request") {
      const q = focused.value.toLowerCase();
      const rows = db.prepare(`SELECT creature_name FROM creature_catalog ORDER BY creature_name ASC`).all();
      const matches = rows
        .filter(r => r.creature_name.toLowerCase().includes(q))
        .slice(0, 25)
        .map(r => ({ name: r.creature_name, value: r.creature_name }));
      await interaction.respond(matches).catch(() => {});
    }
    return;
  }

  if (interaction.isButton()) {
    try {
      if (await handleWellnessHistoryButton(interaction)) return;
    } catch (err) {
      console.error("Button handler error:", err);
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  try {
    switch (interaction.commandName) {
      case "creatures":
        await handleCreatureCommand(interaction, client);
        break;
      case "tree":
        await handleTreeCommand(interaction);
        break;
      case "lounge":
        await handleLoungeCommand(interaction);
        break;
      case "arcade":
        await handleArcadeCommand(interaction);
        break;
      case "leaderboard":
        await handleLeaderboardCommand(interaction);
        break;
      case "wellness":
        await handleWellnessCommand(interaction);
        break;
      case "jail":
        await handleJailCommand(interaction);
        break;
      case "reminder":
        await handleReminderCommand(interaction);
        break;
      case "nest":
        await interaction.reply({
          embeds: [
            makeEmbed(
              "🕯️ The Hollow — Community Lounge",
              "A cozy, unhurried community built around good conversation, recovery & wellness, our Conservatory Christmas Tree, and the Hollow Creature trading card archive.",
              COLORS.burgundy
            )
          ]
        });
        break;
      case "help":
        await interaction.reply({
          embeds: [
            makeEmbed(
              "📜 The Hollow — Command Directory",
              "**☕ The Hearth (`#general-chat`)**\n" +
              "• `/lounge cheers` — Give a public shout-out (+10 Arcade Points)\n" +
              "• `/lounge topic` — Post a conversation starter\n" +
              "• `/lounge spotlight` — View recent community cheers\n\n" +
              "**🎄 Conservatory Tree (`#hollow-tree`)**\n" +
              "• `/tree view` — View our Christmas tree's growth, ornaments & caretakers\n" +
              "• `/tree prompt` — Post today's get-to-know-you question\n" +
              "• `/tree answer` — Answer today's question to water the tree (+5 Arcade Points)\n\n" +
              "**🪺 Nest Wellness (`#nest-wellness`)**\n" +
              "• `/wellness dashboard` — View your tracker, streaks & badges\n" +
              "• `/wellness history` — Browse your past workouts, check-ins & logs\n" +
              "• `/wellness workout` • `/wellness checkin` • `/wellness water` • `/wellness steps` • `/wellness sleep` • `/wellness selfcare`\n\n" +
              "**🦉 Wild Hollow (`#wild-hollow`)**\n" +
              "• Type `catch` in chat when a wild creature spawns\n" +
              "• `/creatures binder` • `/creatures profile` • `/creatures shop` • `/creatures trade` • `/creatures daily`\n\n" +
              "**🎲 Midnight Arcade (`#midnight-arcade`)**\n" +
              "• `/arcade dashboard` • `/arcade menu` • `/arcade madlibs` • `/leaderboard`\n\n" +
              "**⏳ Staff Alerts**\n" +
              "• `/reminder set` • `/reminder duration` • `/reminder list` • `/reminder toggle` • `/reminder test` • `/reminder delete`",
              COLORS.charcoal
            )
          ],
          ephemeral: true
        });
        break;
      case "ping":
        await interaction.reply({ content: `🦉 Pong! Latency: **${client.ws.ping}ms**`, ephemeral: true });
        break;
    }
  } catch (err) {
    console.error(`Command error (${interaction.commandName}):`, err);
    const msg = { content: "⚠️ Something went wrong running that command.", ephemeral: true };
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(msg).catch(() => {});
    } else {
      await interaction.reply(msg).catch(() => {});
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
