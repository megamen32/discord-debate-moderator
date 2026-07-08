// ============================================
// Discord Debate Moderator Bot
// Главный файл — точка входа
// ============================================

require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes } = require('discord.js');
const { handleInteraction } = require('./commands/mod');
const { handleMessage } = require('./handlers/messageMonitor');

// ---- Конфиг ----
const TOKEN = process.env.DISCORD_BOT_TOKEN;
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const GUILD_ID = process.env.DISCORD_GUILD_ID; // null для глобальных команд

if (!TOKEN) {
  console.error('❌ DISCORD_BOT_TOKEN не задан в .env');
  process.exit(1);
}

// ---- Клиент ----
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [],
});

// ---- Регистрация slash-команд при запуске ----
const { modCommand } = require('./commands/mod');

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);

  try {
    console.log('📝 Регистрация slash-команд...');

    if (GUILD_ID) {
      // Гильдейские команды (мгновенно обновляются)
      await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: [modCommand.toJSON()] }
      );
      console.log(`✅ Команды зарегистрированы для гильдии ${GUILD_ID}`);
    } else {
      // Глобальные команды (может занять до часа для распространения)
      await rest.put(
        Routes.applicationCommands(CLIENT_ID),
        { body: [modCommand.toJSON()] }
      );
      console.log('✅ Глобальные команды зарегистрированы');
    }
  } catch (err) {
    console.error('❌ Ошибка регистрации команд:', err);
  }
}

// ---- События ----

client.once('ready', async () => {
  console.log(`🤖 Бот-модератор запущен как ${client.user.tag}`);

  if (CLIENT_ID) {
    await registerCommands();
  }
});

// Обработка slash-команд
client.on('interactionCreate', async (interaction) => {
  try {
    await handleInteraction(interaction);
  } catch (err) {
    console.error('[interactionCreate] Error:', err);
  }
});

// Мониторинг сообщений
client.on('messageCreate', async (message) => {
  try {
    const modResponse = await handleMessage(message);
    if (modResponse) {
      await message.channel.send(modResponse);
    }
  } catch (err) {
    console.error('[messageCreate] Error:', err);
  }
});

// Запуск
client.login(TOKEN);