// ============================================
// Пресеты модерации
// ============================================

const { getAllRuleIds, getRulesByCategory } = require('./rules');

const PRESETS = {
  light: {
    name: 'Лайтовый',
    emoji: '🟢',
    description: 'Следит за порядком — ловит только явные нарушения (оскорбления, переход на личности)',
    strictness: 2,
    enabledRules: [
      'personal_attack',
      'insult',
      'ad_hominem',
    ],
    responseStyle: 'friendly',    // вежливый, мягкий
    maxWarningsBeforeNote: 5,     // после скольких замечаний дать подсказку судье
    autoWarnInterval: 120,        // минимальный интервал между авто-замечаниями (сек)
    tone: 'Уважаемые участники, давайте придерживаться темы и уважать друг друга.',
  },
  hard: {
    name: 'Хардкорный',
    emoji: '🔴',
    description: 'Уровень научной дискуссии — контролирует логические ошибки и качество аргументации',
    strictness: 4,
    enabledRules: getAllRuleIds(), // все правила
    responseStyle: 'strict',
    maxWarningsBeforeNote: 2,
    autoWarnInterval: 30,
    tone: 'Дискуссия ведётся на уровне научного обсуждения. Ожидаю корректную аргументацию.',
  },
  custom: {
    name: 'Кастомный',
    emoji: '⚙️',
    description: 'Настраиваемый режим — вы сами выбираете правила и строгость',
    strictness: 3,
    enabledRules: [
      'personal_attack',
      'insult',
      'straw_man',
    ],
    responseStyle: 'neutral',
    maxWarningsBeforeNote: 3,
    autoWarnInterval: 60,
    tone: 'Модерация включена с пользовательскими настройками.',
  },
};

function getPreset(name) {
  return PRESETS[name] || null;
}

function getPresetNames() {
  return Object.keys(PRESETS);
}

module.exports = { PRESETS, getPreset, getPresetNames };