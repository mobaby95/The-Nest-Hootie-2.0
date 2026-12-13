const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");

const visibilityOption = option =>
  option
    .setName("visibility")
    .setDescription("Choose whether this log posts publicly in chat or privately to you")
    .addChoices(
      { name: "Public (post in chat)", value: "public" },
      { name: "Private (only visible to you)", value: "private" }
    );

const commands = [
  // 1. HOLLOW CREATURES
  new SlashCommandBuilder()
    .setName("creatures")
    .setDescription("Collect, trade, hatch, and inspect Hollow creature trading cards")
    .addSubcommand(sub =>
      sub
        .setName("binder")
        .setDescription("Open your 9-pocket leather collector's card binder")
        .addUserOption(opt => opt.setName("member").setDescription("Member to inspect"))
    )
    .addSubcommand(sub =>
      sub
        .setName("profile")
        .setDescription("Inspect an individual creature trading card")
        .addStringOption(opt =>
          opt.setName("creature").setDescription("Creature name").setAutocomplete(true).setRequired(true)
        )
        .addBooleanOption(opt =>
          opt.setName("shiny").setDescription("Preview the Shiny prismatic foil edition")
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("trade")
        .setDescription("Propose a card-for-card trade with another member")
        .addUserOption(opt => opt.setName("member").setDescription("Member to trade with").setRequired(true))
        .addStringOption(opt =>
          opt.setName("offer").setDescription("Creature card you are offering").setAutocomplete(true).setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName("request").setDescription("Creature card you want in return").setAutocomplete(true).setRequired(true)
        )
        .addBooleanOption(opt =>
          opt.setName("offer_shiny").setDescription("Offer your Shiny foil copy?")
        )
        .addBooleanOption(opt =>
          opt.setName("request_shiny").setDescription("Request their Shiny foil copy?")
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("shop")
        .setDescription("Browse the Hollow Night Market for Lures, Treats, Polish, and Eggs")
    )
    .addSubcommand(sub =>
      sub
        .setName("buy")
        .setDescription("Purchase an item or Mystery Egg using Hollow Coins")
        .addStringOption(opt =>
          opt
            .setName("item")
            .setDescription("Item or Egg to buy")
            .setRequired(true)
            .addChoices(
              { name: "🌙 Moonlight Lure (75 coins)", value: "lure" },
              { name: "🍖 Hollow Catch Treat (50 coins)", value: "treat" },
              { name: "🔥 Ember Egg Accelerator (60 coins)", value: "accelerator" },
              { name: "✨ Prismatic Shiny Polish (250 coins)", value: "polish" },
              { name: "🥚 Mossy Hollow Egg (45 coins)", value: "moss_egg" },
              { name: "🔮 Starlight Egg (120 coins)", value: "starlight_egg" },
              { name: "👑 Royal Sovereign Egg (300 coins)", value: "royal_egg" }
            )
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("polish")
        .setDescription("Use a Prismatic Shiny Polish to upgrade a creature into a Shiny card")
        .addStringOption(opt =>
          opt.setName("creature").setDescription("Creature to polish").setAutocomplete(true).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("equip")
        .setDescription("Equip a caught creature as your active companion for passive perks")
        .addStringOption(opt =>
          opt.setName("creature").setDescription("Creature to equip").setAutocomplete(true).setRequired(true)
        )
        .addBooleanOption(opt =>
          opt.setName("shiny").setDescription("Equip your Shiny copy if owned")
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("fuse")
        .setDescription("Fuse 5 standard duplicates of a creature into a higher-tier Mystery Egg")
        .addStringOption(opt =>
          opt.setName("creature").setDescription("Creature with 5+ standard duplicates").setAutocomplete(true).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("eggs")
        .setDescription("Check your incubating eggs, hatch steps, and bag items")
    )
    .addSubcommand(sub =>
      sub
        .setName("daily")
        .setDescription("Claim your daily Hollow creature pack")
    )
    .addSubcommand(sub =>
      sub
        .setName("gift")
        .setDescription("Gift one of your creature cards to another member")
        .addUserOption(opt => opt.setName("member").setDescription("Recipient").setRequired(true))
        .addStringOption(opt =>
          opt.setName("creature").setDescription("Creature name").setAutocomplete(true).setRequired(true)
        )
        .addBooleanOption(opt =>
          opt.setName("shiny").setDescription("Gift a Shiny foil copy?")
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("leaderboard")
        .setDescription("View creature collection, Shiny, and speed-catch leaderboards")
        .addStringOption(opt =>
          opt
            .setName("type")
            .setDescription("Ranking type")
            .addChoices(
              { name: "Total Creatures Caught", value: "total" },
              { name: "Shiny Cards Collected", value: "shiny" },
              { name: "Fastest Catch Time", value: "fastest" },
              { name: "Unique Species Discovered", value: "unique" }
            )
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("achievements")
        .setDescription("View your Hollow creature milestones")
    )
    .addSubcommand(sub =>
      sub
        .setName("setchannel")
        .setDescription("Set the channel where wild creatures spawn (Manage Server)")
        .addChannelOption(opt => opt.setName("channel").setDescription("Target text channel").setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName("start")
        .setDescription("Start automatic wild creature spawns (Manage Server)")
    )
    .addSubcommand(sub =>
      sub
        .setName("stop")
        .setDescription("Pause automatic wild creature spawns (Manage Server)")
    )
    .addSubcommand(sub =>
      sub
        .setName("spawn")
        .setDescription("Manually spawn a wild creature right now (Manage Server)")
    ),

  // 2. COMMUNITY CHRISTMAS TREE
  new SlashCommandBuilder()
    .setName("tree")
    .setDescription("Grow the server's Community Christmas Tree by answering get-to-know-you questions")
    .addSubcommand(sub =>
      sub
        .setName("view")
        .setDescription("View the Conservatory Christmas Tree, ornaments, countdown, and top caretakers")
    )
    .addSubcommand(sub =>
      sub
        .setName("prompt")
        .setDescription("Post today's get-to-know-you question for the server to water the tree")
    )
    .addSubcommand(sub =>
      sub
        .setName("answer")
        .setDescription("Answer the active question to water the Christmas Tree (+1 drop & +5 coins)")
        .addStringOption(opt =>
          opt.setName("response").setDescription("Your answer to today's question").setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("rename")
        .setDescription("Rename your server's Community Christmas Tree (Manage Server)")
        .addStringOption(opt =>
          opt.setName("name").setDescription("New name for the tree").setRequired(true)
        )
    ),

  // 3. THE PARLOR LOUNGE
  new SlashCommandBuilder()
    .setName("lounge")
    .setDescription("Community Table Topics and member appreciation toasts")
    .addSubcommand(sub =>
      sub
        .setName("cheers")
        .setDescription("Give a public shout-out to another member (+10 Hollow Coins to them)")
        .addUserOption(opt => opt.setName("member").setDescription("Member to recognize").setRequired(true))
        .addStringOption(opt => opt.setName("reason").setDescription("What are you thanking or praising them for?").setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName("topic")
        .setDescription("Post a conversation starter for the lounge")
    )
    .addSubcommand(sub =>
      sub
        .setName("spotlight")
        .setDescription("View recent member cheers in the server")
    ),

  // 4. MIDNIGHT ARCADE
  new SlashCommandBuilder()
    .setName("arcade")
    .setDescription("Midnight Arcade dashboard, leaderboards, and community chat games")
    .addSubcommand(sub =>
      sub
        .setName("dashboard")
        .setDescription("Open your Midnight Arcade balance, stats & game leaderboards")
        .addUserOption(opt => opt.setName("member").setDescription("Member to inspect"))
    )
    .addSubcommand(sub =>
      sub
        .setName("menu")
        .setDescription("View Midnight Arcade rules and active games")
    )
    .addSubcommand(sub =>
      sub
        .setName("madlibs")
        .setDescription("Start a 15-prompt community Madlibs story in this channel")
    )
    .addSubcommand(sub =>
      sub
        .setName("lastletter-start")
        .setDescription("Start a Last Letter word chain in this channel (Manage Server)")
    )
    .addSubcommand(sub =>
      sub
        .setName("lastletter-stop")
        .setDescription("Stop the active Last Letter game in this channel (Manage Server)")
    ),

  // 5. PUBLIC LEADERBOARD
  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Post a public server leaderboard in chat")
    .addStringOption(opt =>
      opt
        .setName("ranking")
        .setDescription("Leaderboard category")
        .addChoices(
          { name: "Midnight Arcade / Hollow Coins", value: "arcade" },
          { name: "Last Letter (Words Played)", value: "lastletter" },
          { name: "Community Madlibs (Words Submitted)", value: "madlibs" },
          { name: "Continue the Story (Lines Added)", value: "story" },
          { name: "Weekly Wellness Points", value: "weekly" },
          { name: "Lifetime Owl XP", value: "lifetime" }
        )
    ),

  // 6. WELLNESS & FITNESS ARCHIVE
  new SlashCommandBuilder()
    .setName("wellness")
    .setDescription("Personal check-ins, workouts, daily habits, history, and timezone settings")
    .addSubcommand(sub =>
      sub
        .setName("dashboard")
        .setDescription("Open your private Nest Archives dashboard")
        .addUserOption(opt => opt.setName("member").setDescription("Member to inspect"))
    )
    .addSubcommand(sub =>
      sub
        .setName("history")
        .setDescription("Browse past wellness & fitness logs (workouts, check-ins, water, steps, sleep)")
        .addStringOption(opt =>
          opt
            .setName("category")
            .setDescription("Filter by log type")
            .addChoices(
              { name: "All Logs", value: "all" },
              { name: "Workouts & Fitness", value: "workout" },
              { name: "Daily Check-Ins", value: "checkin" },
              { name: "Water", value: "water" },
              { name: "Steps", value: "steps" },
              { name: "Sleep", value: "sleep" },
              { name: "Self-Care", value: "selfcare" }
            )
        )
        .addStringOption(opt =>
          opt
            .setName("timeframe")
            .setDescription("How far back to search")
            .addChoices(
              { name: "Last 7 Days", value: "7" },
              { name: "Last 30 Days", value: "30" },
              { name: "All Time", value: "all" }
            )
        )
        .addUserOption(opt =>
          opt
            .setName("member")
            .setDescription("View another member's public wellness logs")
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("checkin")
        .setDescription("Record a daily reflection (+10 Wellness Points)")
        .addStringOption(opt =>
          opt.setName("response").setDescription("How are you arriving tonight?").setRequired(true)
        )
        .addStringOption(visibilityOption)
    )
    .addSubcommand(sub =>
      sub
        .setName("water")
        .setDescription("Log cups of water drank today")
        .addNumberOption(opt =>
          opt.setName("cups").setDescription("Number of cups").setMinValue(0.25).setMaxValue(50).setRequired(true)
        )
        .addStringOption(visibilityOption)
    )
    .addSubcommand(sub =>
      sub
        .setName("steps")
        .setDescription("Log your daily step count")
        .addIntegerOption(opt =>
          opt.setName("count").setDescription("Total steps").setMinValue(1).setMaxValue(200000).setRequired(true)
        )
        .addStringOption(visibilityOption)
    )
    .addSubcommand(sub =>
      sub
        .setName("sleep")
        .setDescription("Log hours of sleep")
        .addNumberOption(opt =>
          opt.setName("hours").setDescription("Hours slept").setMinValue(0.5).setMaxValue(24).setRequired(true)
        )
        .addStringOption(visibilityOption)
    )
    .addSubcommand(sub =>
      sub
        .setName("selfcare")
        .setDescription("Log a self-care ritual")
        .addStringOption(opt =>
          opt.setName("activity").setDescription("What did you do for yourself?").setRequired(true)
        )
        .addStringOption(visibilityOption)
    )
    .addSubcommand(sub =>
      sub
        .setName("workout")
        .setDescription("Log a movement or workout session")
        .addStringOption(opt =>
          opt.setName("activity").setDescription("Type of movement or workout").setRequired(true)
        )
        .addIntegerOption(opt =>
          opt.setName("minutes").setDescription("Duration in minutes").setMinValue(1).setMaxValue(600)
        )
        .addStringOption(visibilityOption)
    )
    .addSubcommand(sub =>
      sub
        .setName("challenges")
        .setDescription("View weekly challenges")
    )
    .addSubcommand(sub =>
      sub
        .setName("timezone-set")
        .setDescription("Set your local time zone for daily resets")
        .addStringOption(opt =>
          opt.setName("zone").setDescription("IANA time zone (e.g., America/Los_Angeles)").setAutocomplete(true).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("timezone-view")
        .setDescription("View your saved time zone")
    ),

  // 7. MODERATION JAIL
  new SlashCommandBuilder()
    .setName("jail")
    .setDescription("Manage Nest Jail sentences (Moderators & Admins only)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName("lock")
        .setDescription("Send a member to Nest Jail for a set duration")
        .addUserOption(opt => opt.setName("member").setDescription("Member to jail").setRequired(true))
        .addIntegerOption(opt =>
          opt.setName("minutes").setDescription("Sentence duration in minutes").setMinValue(1).setMaxValue(10080).setRequired(true)
        )
        .addStringOption(opt => opt.setName("reason").setDescription("Reason for sentence"))
    )
    .addSubcommand(sub =>
      sub
        .setName("release")
        .setDescription("Release a member from Nest Jail early")
        .addUserOption(opt => opt.setName("member").setDescription("Member to release").setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName("status")
        .setDescription("View everyone currently serving time in Nest Jail")
    ),

  // 8. SERVER REMINDERS
  new SlashCommandBuilder()
    .setName("reminder")
    .setDescription("Create and adjust recurring or one-time server alert notifications")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName("set")
        .setDescription("Schedule a new alert notification")
        .addIntegerOption(opt =>
          opt.setName("duration").setDescription("How often to alert (e.g., 30, 2, 12)").setMinValue(1).setMaxValue(10080).setRequired(true)
        )
        .addStringOption(opt =>
          opt
            .setName("unit")
            .setDescription("Time unit (defaults to minutes)")
            .addChoices(
              { name: "Minutes", value: "minutes" },
              { name: "Hours", value: "hours" },
              { name: "Days", value: "days" }
            )
        )
        .addStringOption(opt =>
          opt.setName("message").setDescription("Reminder message text").setRequired(true)
        )
        .addChannelOption(opt =>
          opt.setName("channel").setDescription("Channel to post in (defaults to current channel)")
        )
        .addStringOption(opt =>
          opt.setName("title").setDescription("Custom embed title (optional)")
        )
        .addBooleanOption(opt =>
          opt.setName("repeat").setDescription("Repeat automatically? (Default: True)")
        )
        .addRoleOption(opt =>
          opt.setName("ping_role").setDescription("Role to ping when it alerts (optional)")
        )
        .addUserOption(opt =>
          opt.setName("ping_user").setDescription("Member to ping when it alerts (optional)")
        )
        .addStringOption(opt =>
          opt
            .setName("ping_everyone")
            .setDescription("Ping @everyone or @here? (optional)")
            .addChoices(
              { name: "@everyone", value: "everyone" },
              { name: "@here", value: "here" }
            )
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("duration")
        .setDescription("Change the alert duration of an existing reminder")
        .addIntegerOption(opt =>
          opt.setName("id").setDescription("Reminder ID number (from /reminder list)").setMinValue(1).setRequired(true)
        )
        .addIntegerOption(opt =>
          opt.setName("duration").setDescription("New duration number").setMinValue(1).setMaxValue(10080).setRequired(true)
        )
        .addStringOption(opt =>
          opt
            .setName("unit")
            .setDescription("Time unit (defaults to minutes)")
            .addChoices(
              { name: "Minutes", value: "minutes" },
              { name: "Hours", value: "hours" },
              { name: "Days", value: "days" }
            )
        )
        .addBooleanOption(opt =>
          opt.setName("reset_timer").setDescription("Restart the countdown from right now? (Default: True)")
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("list")
        .setDescription("View all active and paused server reminders")
    )
    .addSubcommand(sub =>
      sub
        .setName("toggle")
        .setDescription("Pause or resume a reminder")
        .addIntegerOption(opt =>
          opt.setName("id").setDescription("Reminder ID number").setMinValue(1).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("test")
        .setDescription("Send a preview alert of a reminder right now")
        .addIntegerOption(opt =>
          opt.setName("id").setDescription("Reminder ID number").setMinValue(1).setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("delete")
        .setDescription("Delete a reminder permanently")
        .addIntegerOption(opt =>
          opt.setName("id").setDescription("Reminder ID number").setMinValue(1).setRequired(true)
        )
    ),

  // 9. ABOUT, HELP & PING
  new SlashCommandBuilder()
    .setName("nest")
    .setDescription("About The Hollow and Hootie 2.0"),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Browse commands for The Parlor, Hollow Tree, Wild Hollow, and Midnight Arcade"),

  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check Hootie 2.0's response latency")
].map(cmd => cmd.toJSON());

module.exports = { commands };
3. Full Updated index.js
JavaScript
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
