// ============================================
// Slash-команда /mod с подкомандами
// ============================================

const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { getPreset, getPresetNames } = require('../data/presets');
const { getRuleById, getRulesByCategory, getAllRuleIds, RULES } = require('../data/rules');
const { getStateSummary } = require('../handlers/channelState');

// ---- /mod start ----
const startSubcommand = {
  name: 'start',
  description: 'Включить модерацию в этом канале',
  async execute(interaction) {
    const { activate, isActive } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Модерация уже включена в этом канале.', ephemeral: true });
    }

    // Parse options
    const presetOption = interaction.options.getString('preset') || 'custom';
    const preset = getPreset(presetOption);

    if (!preset) {
      return interaction.reply({ content: `❌ Неизвестный пресет: ${presetOption}`, ephemeral: true });
    }

    const state = activate(channelId, preset);

    // Override strictness if specified
    const strictness = interaction.options.getInteger('strictness');
    if (strictness !== null) {
      const { setStrictness } = require('../handlers/channelState');
      setStrictness(channelId, strictness);
    }

    const topic = interaction.options.getString('topic');
    if (topic) {
      const { setTopic } = require('../handlers/channelState');
      setTopic(channelId, topic);
    }

    const summary = getStateSummary(channelId);

    const embed = new EmbedBuilder()
      .setColor(0x00AA00)
      .setTitle(`${preset.emoji} Модерация включена`)
      .setDescription(preset.tone)
      .addFields(
        { name: 'Режим', value: `${preset.emoji} ${preset.name}`, inline: true },
        { name: 'Строгость', value: `${'█'.repeat(summary.strictness)}${'░'.repeat(5 - summary.strictness)} ${summary.strictness}/5`, inline: true },
        { name: 'Правил активно', value: `${summary.enabledRules.length}`, inline: true },
      )
      .setTimestamp();

    if (topic) {
      embed.addFields({ name: 'Тема дискуссии', value: topic });
    }

    return interaction.reply({ embeds: [embed] });
  },
};

// ---- /mod stop ----
const stopSubcommand = {
  name: 'stop',
  description: 'Выключить модерацию в этом канале',
  async execute(interaction) {
    const { deactivate, isActive } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Модерация не включена в этом канале.', ephemeral: true });
    }

    deactivate(channelId);

    return interaction.reply({
      content: '🛑 Модерация выключена. Хорошей дискуссии!',
      ephemeral: false,
    });
  },
};

// ---- /mod preset ----
const presetSubcommand = {
  name: 'preset',
  description: 'Изменить пресет модерации',
  async execute(interaction) {
    const { isActive, activate, getChannelState } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Сначала включите модерацию: `/mod start`', ephemeral: true });
    }

    const presetName = interaction.options.getString('name');
    const preset = getPreset(presetName);

    if (!preset) {
      return interaction.reply({ content: `❌ Неизвестный пресет: ${presetName}`, ephemeral: true });
    }

    activate(channelId, preset);
    const summary = getStateSummary(channelId);

    const embed = new EmbedBuilder()
      .setColor(0x4488FF)
      .setTitle(`${preset.emoji} Пресет изменён: ${preset.name}`)
      .setDescription(preset.description)
      .addFields(
        { name: 'Правил активно', value: `${summary.enabledRules.length}`, inline: true },
        { name: 'Строгость', value: `${'█'.repeat(summary.strictness)}${'░'.repeat(5 - summary.strictness)} ${summary.strictness}/5`, inline: true },
      )
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};

// ---- /mod strictness ----
const strictnessSubcommand = {
  name: 'strictness',
  description: 'Изменить уровень строгости (1-5)',
  async execute(interaction) {
    const { isActive, setStrictness } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Сначала включите модерацию: `/mod start`', ephemeral: true });
    }

    const level = interaction.options.getInteger('level');
    const newLevel = setStrictness(channelId, level);

    const descriptions = {
      1: '😮‍💨 Минимальная — только явные оскорбления',
      2: '🙂 Мягкая — базовые нарушения',
      3: '😐 Умеренная — базовые + некоторые продвинутые',
      4: '🧐 Строгая — все продвинутые правила',
      5: '⚖️ Жёсткая — научный уровень дискуссии',
    };

    return interaction.reply({
      content: `📏 Строгость изменена: ${'█'.repeat(newLevel)}${'░'.repeat(5 - newLevel)} **${newLevel}/5**\n${descriptions[newLevel]}`,
    });
  },
};

// ---- /mod rules ----
const rulesSubcommand = {
  name: 'rules',
  description: 'Показать список всех правил и их статус',
  async execute(interaction) {
    const { isActive, getEnabledRules } = require('../handlers/channelState');
    const channelId = interaction.channelId;
    const showAll = interaction.options.getBoolean('all') || false;

    if (!isActive(channelId) && !showAll) {
      return interaction.reply({ content: '⚠️ Модерация не включена. Используйте `/mod rules all: true` чтобы посмотреть все правила.', ephemeral: true });
    }

    const enabledRules = isActive(channelId) ? getEnabledRules(channelId) : new Set();
    const basicRules = getRulesByCategory('basic');
    const advancedRules = getRulesByCategory('advanced');

    const formatRule = (rule) => {
      const enabled = enabledRules.has(rule.id);
      const icon = enabled ? '✅' : '⬜';
      return `${icon} **${rule.name}** — ${rule.description}`;
    };

    const embed = new EmbedBuilder()
      .setColor(0x8844FF)
      .setTitle('📋 Правила модерации')
      .setDescription(showAll ? 'Все доступные правила:' : `Активные правила (${enabledRules.size}/${getAllRuleIds().length}):`)
      .addFields(
        {
          name: '── Базовые правила ──',
          value: basicRules.map(formatRule).join('\n\n'),
          inline: false,
        },
        {
          name: '── Продвинутые (логические ошибки) ──',
          value: advancedRules.map(formatRule).join('\n\n'),
          inline: false,
        },
      )
      .setFooter({ text: 'Включить/выключить правило: /mod toggle' })
      .setTimestamp();

    // Discord embed field value limit is 1024 chars — split if needed
    // We'll truncate and handle it
    for (const field of embed.data.fields || []) {
      if (field.value && field.value.length > 1024) {
        // Truncate to ~1000 chars
        field.value = field.value.substring(0, 997) + '...';
      }
    }

    return interaction.reply({ embeds: [embed], ephemeral: false });
  },
};

// ---- /mod toggle ----
const toggleSubcommand = {
  name: 'toggle',
  description: 'Включить или выключить конкретное правило',
  async execute(interaction) {
    const { isActive, toggleRule, getEnabledRules } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Сначала включите модерацию: `/mod start`', ephemeral: true });
    }

    const ruleId = interaction.options.getString('rule');
    const rule = getRuleById(ruleId);

    if (!rule) {
      return interaction.reply({
        content: `❌ Неизвестное правило: ${ruleId}\nИспользуйте /mod rules чтобы увидеть все правила.`,
        ephemeral: true,
      });
    }

    const isNowEnabled = toggleRule(channelId, ruleId);
    const status = isNowEnabled ? '✅ **Включено**' : '⬜ **Выключено**';

    return interaction.reply({
      content: `${status}: **${rule.name}** — ${rule.description}`,
    });
  },
};

// ---- /mod status ----
const statusSubcommand = {
  name: 'status',
  description: 'Показать текущий статус модерации',
  async execute(interaction) {
    const { isActive, getStateSummary, getUserWarnings } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '🛑 Модерация выключена в этом канале.', ephemeral: true });
    }

    const summary = getStateSummary(channelId);
    const state = require('../handlers/channelState').getChannelState(channelId);

    const warningsList = Object.entries(state.userWarnings)
      .map(([uid, data]) => `- <@${uid}>: ${data.count} замечаний`)
      .join('\n') || 'Пока нет замечаний';

    const embed = new EmbedBuilder()
      .setColor(0x44AA88)
      .setTitle('📊 Статус модерации')
      .addFields(
        { name: 'Статус', value: '🟢 Активна', inline: true },
        { name: 'Режим', value: summary.preset, inline: true },
        { name: 'Строгость', value: `${'█'.repeat(summary.strictness)}${'░'.repeat(5 - summary.strictness)} ${summary.strictness}/5`, inline: true },
        { name: 'Правил активно', value: `${summary.enabledRules.length}/${getAllRuleIds().length}`, inline: true },
        { name: 'Участников с замечаниями', value: `${summary.participants}`, inline: true },
        { name: 'Замечания', value: warningsList, inline: false },
      );

    if (summary.topic) {
      embed.addFields({ name: 'Тема дискуссии', value: summary.topic });
    }

    embed.setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: false });
  },
};

// ---- /mod topic ----
const topicSubcommand = {
  name: 'topic',
  description: 'Задать тему дискуссии (помогает боту понимать контекст)',
  async execute(interaction) {
    const { isActive, setTopic } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Сначала включите модерацию: `/mod start`', ephemeral: true });
    }

    const topic = interaction.options.getString('тема');
    setTopic(channelId, topic);

    return interaction.reply({
      content: `📝 Тема дискуссии установлена: **${topic}**\nБот будет учитывать контекст темы при анализе.`,
    });
  },
};

// ---- /mod reset ----
const resetSubcommand = {
  name: 'reset',
  description: 'Сбросить все предупреждения участника',
  async execute(interaction) {
    const { isActive, resetUserWarnings } = require('../handlers/channelState');
    const channelId = interaction.channelId;

    if (!isActive(channelId)) {
      return interaction.reply({ content: '⚠️ Модерация не включена.', ephemeral: true });
    }

    const user = interaction.options.getUser('user');
    if (!user) {
      return interaction.reply({ content: '❌ Укажите пользователя.', ephemeral: true });
    }

    resetUserWarnings(channelId, user.id);
    return interaction.reply({
      content: `🔄 Предупреждения для <@${user.id}> сброшены.`,
    });
  },
};

// ============ РЕГИСТРАЦИЯ КОМАНДЫ ============

const modCommand = new SlashCommandBuilder()
  .setName('mod')
  .setDescription('Модератор дискуссий — следит за качеством аргументации');

// /mod start
modCommand.addSubcommand(sub =>
  sub
    .setName('start')
    .setDescription('Включить модерацию')
    .addStringOption(opt =>
      opt
        .setName('preset')
        .setDescription('Пресет модерации')
        .setRequired(false)
        .addChoices(
          { name: '🟢 Лайтовый — просто порядок', value: 'light' },
          { name: '🔴 Хардкорный — научная дискуссия', value: 'hard' },
          { name: '⚙️ Кастомный — свои настройки', value: 'custom' },
        )
    )
    .addIntegerOption(opt =>
      opt
        .setName('strictness')
        .setDescription('Уровень строгости (1-5)')
        .setMinValue(1)
        .setMaxValue(5)
        .setRequired(false)
    )
    .addStringOption(opt =>
      opt
        .setName('topic')
        .setDescription('Тема дискуссии')
        .setRequired(false)
    )
);

// /mod stop
modCommand.addSubcommand(sub =>
  sub.setName('stop').setDescription('Выключить модерацию')
);

// /mod preset
modCommand.addSubcommand(sub =>
  sub
    .setName('preset')
    .setDescription('Изменить пресет')
    .addStringOption(opt =>
      opt
        .setName('name')
        .setDescription('Пресет')
        .setRequired(true)
        .addChoices(
          { name: '🟢 Лайтовый', value: 'light' },
          { name: '🔴 Хардкорный', value: 'hard' },
          { name: '⚙️ Кастомный', value: 'custom' },
        )
    )
);

// /mod strictness
modCommand.addSubcommand(sub =>
  sub
    .setName('strictness')
    .setDescription('Уровень строгости (1-5)')
    .addIntegerOption(opt =>
      opt
        .setName('level')
        .setDescription('Уровень 1 (мягко) — 5 (жёстко)')
        .setMinValue(1)
        .setMaxValue(5)
        .setRequired(true)
    )
);

// /mod rules
modCommand.addSubcommand(sub =>
  sub
    .setName('rules')
    .setDescription('Показать правила')
    .addBooleanOption(opt =>
      opt
        .setName('all')
        .setDescription('Показать все правила (даже если модерация выключена)')
        .setRequired(false)
    )
);

// /mod toggle
modCommand.addSubcommand(sub =>
  sub
    .setName('toggle')
    .setDescription('Включить/выключить правило')
    .addStringOption(opt =>
      opt
        .setName('rule')
        .setDescription('ID правила (например: personal_attack, post_hoc)')
        .setRequired(true)
    )
);

// /mod status
modCommand.addSubcommand(sub =>
  sub.setName('status').setDescription('Статус модерации')
);

// /mod topic
modCommand.addSubcommand(sub =>
  sub
    .setName('topic')
    .setDescription('Задать тему дискуссии')
    .addStringOption(opt =>
      opt
        .setName('тема')
        .setDescription('Тема для контекста')
        .setRequired(true)
    )
);

// /mod reset
modCommand.addSubcommand(sub =>
  sub
    .setName('reset')
    .setDescription('Сбросить предупреждения пользователя')
    .addUserOption(opt =>
      opt
        .setName('user')
        .setDescription('Пользователь')
        .setRequired(true)
    )
);

// Обработчик подкоманд
const subcommandHandlers = {
  start: startSubcommand,
  stop: stopSubcommand,
  preset: presetSubcommand,
  strictness: strictnessSubcommand,
  rules: rulesSubcommand,
  toggle: toggleSubcommand,
  status: statusSubcommand,
  topic: topicSubcommand,
  reset: resetSubcommand,
};

async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand()) return false;
  if (interaction.commandName !== 'mod') return false;

  const subcommand = interaction.options.getSubcommand();
  const handler = subcommandHandlers[subcommand];

  if (!handler) {
    return interaction.reply({ content: `❌ Неизвестная подкоманда: ${subcommand}`, ephemeral: true });
  }

  try {
    await handler.execute(interaction);
  } catch (err) {
    console.error(`[/mod ${subcommand}] Error:`, err);
    const errorMessage = `❌ Ошибка: ${err.message}`;
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: errorMessage, ephemeral: true });
    } else {
      await interaction.reply({ content: errorMessage, ephemeral: true });
    }
  }

  return true;
}

module.exports = { modCommand, handleInteraction };