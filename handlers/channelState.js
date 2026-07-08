// ============================================
// Управление состоянием модерации по каналам
// ============================================

// Структура состояния одного канала:
// {
//   active: boolean,
//   preset: string,
//   strictness: 1-5,
//   enabledRules: Set<string>,
//   responseStyle: 'friendly' | 'neutral' | 'strict',
//   maxWarningsBeforeNote: number,
//   autoWarnInterval: number,
//   tone: string,
//   userWarnings: { userId: { count, lastWarn, violations: [] } },
//   messageHistory: [{ userId, content, timestamp }],
//   discussionTopic: string | null,
// }

const channelStates = new Map(); // channelId -> state

function getChannelState(channelId) {
  if (!channelStates.has(channelId)) {
    channelStates.set(channelId, createDefaultState());
  }
  return channelStates.get(channelId);
}

function setChannelState(channelId, state) {
  channelStates.set(channelId, state);
}

function isActive(channelId) {
  const state = getChannelState(channelId);
  return state.active;
}

function activate(channelId, preset) {
  const state = getChannelState(channelId);
  state.active = true;
  state.preset = preset.name;
  state.strictness = preset.strictness;
  state.enabledRules = new Set(preset.enabledRules);
  state.responseStyle = preset.responseStyle;
  state.maxWarningsBeforeNote = preset.maxWarningsBeforeNote;
  state.autoWarnInterval = preset.autoWarnInterval;
  state.tone = preset.tone;
  state.userWarnings = {};
  state.messageHistory = [];
  state.discussionTopic = null;
  return state;
}

function deactivate(channelId) {
  const state = getChannelState(channelId);
  state.active = false;
  state.userWarnings = {};
  state.messageHistory = [];
  return state;
}

function getStrictness(channelId) {
  return getChannelState(channelId).strictness;
}

function setStrictness(channelId, level) {
  const state = getChannelState(channelId);
  state.strictness = Math.max(1, Math.min(5, level));
  return state.strictness;
}

function toggleRule(channelId, ruleId) {
  const state = getChannelState(channelId);
  if (state.enabledRules.has(ruleId)) {
    state.enabledRules.delete(ruleId);
    return false;
  } else {
    state.enabledRules.add(ruleId);
    return true;
  }
}

function getEnabledRules(channelId) {
  return getChannelState(channelId).enabledRules;
}

function addWarning(channelId, userId, violation) {
  const state = getChannelState(channelId);
  if (!state.userWarnings[userId]) {
    state.userWarnings[userId] = { count: 0, lastWarn: 0, violations: [] };
  }
  const uw = state.userWarnings[userId];
  uw.count++;
  uw.lastWarn = Date.now();
  uw.violations.push({ ...violation, timestamp: Date.now() });
  return uw;
}

function getUserWarnings(channelId, userId) {
  const state = getChannelState(channelId);
  return state.userWarnings[userId] || null;
}

function resetUserWarnings(channelId, userId) {
  const state = getChannelState(channelId);
  if (state.userWarnings[userId]) {
    state.userWarnings[userId] = { count: 0, lastWarn: 0, violations: [] };
  }
}

function canAutoWarn(channelId) {
  const state = getChannelState(channelId);
  const now = Date.now();
  // Check last auto-warn across all users
  let lastAutoWarn = 0;
  for (const uw of Object.values(state.userWarnings)) {
    if (uw.lastWarn > lastAutoWarn) lastAutoWarn = uw.lastWarn;
  }
  return (now - lastAutoWarn) >= (state.autoWarnInterval * 1000);
}

function addMessage(channelId, userId, content) {
  const state = getChannelState(channelId);
  state.messageHistory.push({
    userId,
    content,
    timestamp: Date.now(),
  });
  // Keep last 50 messages for context
  if (state.messageHistory.length > 50) {
    state.messageHistory.shift();
  }
}

function getRecentMessages(channelId, count = 10) {
  const state = getChannelState(channelId);
  return state.messageHistory.slice(-count);
}

function setTopic(channelId, topic) {
  const state = getChannelState(channelId);
  state.discussionTopic = topic;
}

function getTopic(channelId) {
  return getChannelState(channelId).discussionTopic;
}

function createDefaultState() {
  return {
    active: false,
    preset: 'custom',
    strictness: 3,
    enabledRules: new Set(),
    responseStyle: 'neutral',
    maxWarningsBeforeNote: 3,
    autoWarnInterval: 60,
    tone: '',
    userWarnings: {},
    messageHistory: [],
    discussionTopic: null,
  };
}

function getStateSummary(channelId) {
  const state = getChannelState(channelId);
  return {
    active: state.active,
    preset: state.preset,
    strictness: state.strictness,
    enabledRules: [...state.enabledRules],
    responseStyle: state.responseStyle,
    tone: state.tone,
    topic: state.discussionTopic,
    participants: Object.keys(state.userWarnings).length,
  };
}

module.exports = {
  getChannelState,
  isActive,
  activate,
  deactivate,
  getStrictness,
  setStrictness,
  toggleRule,
  getEnabledRules,
  addWarning,
  getUserWarnings,
  resetUserWarnings,
  canAutoWarn,
  addMessage,
  getRecentMessages,
  setTopic,
  getTopic,
  getStateSummary,
  createDefaultState,
};