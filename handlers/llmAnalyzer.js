// ============================================
// LLM-анализатор для продвинутых правил
// Использует z-ai-web-dev-sdk для анализа сообщений
// ============================================

// Если SDK недоступен, будет использоваться локальный анализ

async function analyzeWithSDK(messages, enabledRules, language = 'ru') {
  try {
    const { ZAI } = await import('z-ai-web-dev-sdk');
    const sdk = new ZAI();

    const rulesDescriptions = enabledRules
      .map(id => {
        const { getRuleById } = require('../data/rules');
        const rule = getRuleById(id);
        return rule ? `- ${rule.name}: ${rule.description}. Примеры: ${rule.examples.join('; ')}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const recentMessages = messages
      .map(m => `[${m.userId}]: ${m.content}`)
      .join('\n');

    const prompt = `Ты — модератор дискуссии. Анализируй последние сообщения и проверь, нарушены ли следующие правила:

${rulesDescriptions}

Последние сообщения:
${recentMessages}

${language === 'ru' ? 'Язык дискуссии: русский. Отвечай на русском.' : 'Language: English. Reply in English.'}

Верни ТОЛЬКО JSON без markdown. Формат:
{
  "violations": [
    {
      "userId": "string — ID нарушителя",
      "ruleId": "string — ID нарушенного правила",
      "messageSnippet": "string — цитата-пример нарушения (максимум 50 символов)",
      "explanation": "string — краткое объяснение почему это нарушение (1-2 предложения)",
      "confidence": "number от 0.0 до 1.0"
    }
  ],
  "context": "string — краткая заметка о контексте дискуссии (1 предложение)"
}

Если нарушений нет — верни {"violations": [], "context": "..."}. Будь строгим но справедливым — не лови на мелочах при низкой уверенности. Минимальный confidence для срабатывания: 0.6.`;

    const response = await sdk.chat.completions.create({
      model: 'glm-4-flash',
      messages: [
        { role: 'system', content: 'Ты аналитический модератор дискуссий. Отвечай ТОЛЬКО валидным JSON.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
    });

    const content = response.choices[0]?.message?.content || '{}';
    // Strip markdown code blocks if present
    const cleaned = content.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    // Filter by confidence threshold
    parsed.violations = (parsed.violations || []).filter(v => v.confidence >= 0.6);

    return parsed;
  } catch (err) {
    console.error('[LLM Analyzer] SDK error, falling back to local analysis:', err.message);
    return analyzeLocal(messages, enabledRules);
  }
}

// Локальный fallback — простое ключевое слово + эвристика
function analyzeLocal(messages, enabledRules) {
  const { getRuleById } = require('../data/rules');
  const violations = [];

  for (const msg of messages) {
    const lowerContent = msg.content.toLowerCase();

    for (const ruleId of enabledRules) {
      const rule = getRuleById(ruleId);
      if (!rule) continue;

      // Skip LLM-only rules in local mode
      if (rule.needsLLM && (!rule.keywords || rule.keywords.length === 0)) continue;

      // Keyword matching
      if (rule.keywords && rule.keywords.length > 0) {
        const matched = rule.keywords.some(kw => lowerContent.includes(kw.toLowerCase()));
        if (matched) {
          violations.push({
            userId: msg.userId,
            ruleId: rule.id,
            messageSnippet: msg.content.substring(0, 50),
            explanation: `Обнаружено: ${rule.name}`,
            confidence: 0.8,
          });
        }
      }
    }
  }

  return { violations, context: '' };
}

// Главная функция анализа
async function analyzeMessages(channelId, newMessage) {
  const { getEnabledRules, getRecentMessages, getStrictness } = require('./channelState');
  const enabledRules = getEnabledRules(channelId);

  if (enabledRules.size === 0) return { violations: [], context: '' };

  const strictness = getStrictness(channelId);
  const recentMessages = getRecentMessages(channelId, 15);

  // Для LLM-зависимых правил используем SDK, для keyword — локально
  const { getRuleById } = require('../data/rules');
  const needsLLMRules = [...enabledRules].filter(id => {
    const rule = getRuleById(id);
    return rule && rule.needsLLM;
  });
  const keywordOnlyRules = [...enabledRules].filter(id => {
    const rule = getRuleById(id);
    return rule && !rule.needsLLM;
  });

  // Always do local keyword check first
  let result = analyzeLocal(recentMessages, keywordOnlyRules);

  // If there are LLM rules, do SDK analysis
  if (needsLLMRules.length > 0) {
    try {
      const llmResult = await analyzeWithSDK(recentMessages, needsLLMRules);
      result.violations = [...result.violations, ...(llmResult.violations || [])];
      if (llmResult.context) result.context = llmResult.context;
    } catch (err) {
      console.error('[LLM Analyzer] Failed:', err.message);
    }
  }

  // Apply strictness filter — higher strictness = lower confidence threshold
  const minConfidence = 1.0 - (strictness * 0.12); // strictness 1->0.88, 5->0.40
  result.violations = result.violations.filter(v => v.confidence >= minConfidence);

  return result;
}

module.exports = { analyzeMessages, analyzeWithSDK, analyzeLocal };