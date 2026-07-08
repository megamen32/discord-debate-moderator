// ============================================
// Монитор сообщений — анализирует и выдаёт замечания
// ============================================

const { isActive, addMessage, addWarning, canAutoWarn, getUserWarnings, getChannelState } = require('./channelState');
const { analyzeMessages } = require('./llmAnalyzer');
const { getRuleById } = require('../data/rules');

// Стили ответов модератора
const RESPONSE_STYLES = {
  friendly: {
    prefix: ['😊 Эй,', '🤗 Слушай,', '💡 Знаешь,', '👏 Кстати,'],
    severity1: 'небольшой совет',
    severity2: 'обрати внимание',
    severity3: 'давай без этого, ок?',
  },
  neutral: {
    prefix: ['📌', '💬', '📢'],
    severity1: 'замечание',
    severity2: 'предупреждение',
    severity3: 'нарушение',
  },
  strict: {
    prefix: ['⛔', '🚫', '⚠️'],
    severity1: 'замечание',
    severity2: 'предупреждение',
    severity3: 'нарушение',
  },
};

function getStylePrefixes(style) {
  return RESPONSE_STYLES[style] || RESPONSE_STYLES.neutral;
}

function getSeverityLevel(warningCount) {
  if (warningCount <= 1) return 1;
  if (warningCount <= 3) return 2;
  return 3;
}

function formatModeratorMessage(channelId, violations, userId, username) {
  const state = getChannelState(channelId);
  const style = state.responseStyle || 'neutral';
  const prefixes = getStylePrefixes(style);
  const warnings = getUserWarnings(channelId, userId);
  const warningCount = warnings ? warnings.count : 0;
  const severity = getSeverityLevel(warningCount);

  const prefix = prefixes.prefix[Math.floor(Math.random() * prefixes.prefix.length)];

  const violationDetails = violations.map(v => {
    const rule = getRuleById(v.ruleId);
    if (!rule) return null;

    let text = '';

    if (severity === 1) {
      text = `${prefix} @${username}, ${prefixes.severity1}: **${rule.name}** — ${rule.description}.`;
    } else if (severity === 2) {
      text = `${prefix} @${username}, **${prefixes.severity2}**: **${rule.name}** — ${v.explanation || rule.description}.`;
    } else {
      text = `${prefix} @${username}, **${prefixes.severity3}**: **${rule.name}** — ${v.explanation || rule.description}. Это уже не первый раз.`;
    }

    return text;
  }).filter(Boolean);

  let result = violationDetails.join('\n\n');

  // Добавить подсказку для судьи если превысили порог
  if (warnings && warnings.count >= state.maxWarningsBeforeNote) {
    const judgeHints = violations
      .map(v => {
        const rule = getRuleById(v.ruleId);
        return rule ? rule.hint : null;
      })
      .filter(Boolean)
      .join('\n');

    if (judgeHints) {
      result += `\n\n---\n📋 **Заметка для судьи/модератора:**\n${judgeHints}`;
    }
  }

  return result;
}

// Главная функция обработки входящего сообщения
async function handleMessage(message) {
  const channelId = message.channelId;
  const userId = message.author.id;
  const username = message.author.username;
  const content = message.content;

  // Не анализируем ботов
  if (message.author.bot) return null;

  // Не анализируем если модерация выключена
  if (!isActive(channelId)) return null;

  // Не анализируем команды
  if (content.startsWith('/')) return null;

  // Сохраняем сообщение в историю
  addMessage(channelId, userId, content);

  // Проверяем интервал автовыдачи замечаний
  if (!canAutoWarn(channelId)) return null;

  // Анализируем
  const result = await analyzeMessages(channelId, message);

  if (!result.violations || result.violations.length === 0) return null;

  // Фильтруем только нарушения текущего пользователя из нового сообщения
  const userViolations = result.violations.filter(v => v.userId === userId);

  if (userViolations.length === 0) return null;

  // Записываем предупреждения
  for (const violation of userViolations) {
    addWarning(channelId, userId, violation);
  }

  // Формируем ответ модератора
  return formatModeratorMessage(channelId, userViolations, userId, username);
}

module.exports = { handleMessage, formatModeratorMessage };