const { createAnthropic } = require('@ai-sdk/anthropic');
const { createOpenAI } = require('@ai-sdk/openai');
const { createGoogleGenerativeAI } = require('@ai-sdk/google');

const MODEL_MAP = {
  anthropic: { default: 'claude-sonnet-4-6', fast: 'claude-haiku-4-5-20251001' },
  openai:    { default: 'gpt-4o',            fast: 'gpt-4o-mini' },
  google:    { default: 'gemini-2.0-flash',  fast: 'gemini-2.0-flash-lite' },
};

const providerFactories = {
  anthropic: () => createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY }),
  openai:    () => createOpenAI({ apiKey: process.env.OPENAI_API_KEY }),
  google:    () => createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY }),
};

const KEY_ENV = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
};

// Cache provider instances per provider name (created lazily on first call)
const providerCache = {};

/**
 * Return a Vercel AI SDK model instance for the configured provider.
 *
 * @param {'default'|'fast'} [tier='default'] - Model tier
 * @returns AI SDK LanguageModel
 */
function getModel(tier = 'default') {
  const providerName = (process.env.AI_PROVIDER || 'anthropic').toLowerCase();

  const modelIds = MODEL_MAP[providerName];
  if (!modelIds) {
    throw new Error(`Unknown AI_PROVIDER "${providerName}". Supported: ${Object.keys(MODEL_MAP).join(', ')}`);
  }
  // No key is a deployment choice, not a crash: a clean 503 the app can
  // show ("log it by search instead"), never an SDK stack as a 500.
  if (!String(process.env[KEY_ENV[providerName]] || '').trim()) {
    const err = new Error('AI food logging is not configured on this server. Search for the food instead.');
    err.statusCode = 503;
    throw err;
  }

  // Lazily create and cache the provider instance
  if (!providerCache[providerName]) {
    const factory = providerFactories[providerName];
    providerCache[providerName] = factory();
    console.log(`[AI Provider] Initialized provider: ${providerName}`);
  }

  const modelId = modelIds[tier] || modelIds.default;
  console.log(`[AI Provider] Using ${providerName} / ${modelId} (tier: ${tier})`);

  const provider = providerCache[providerName];
  return provider(modelId);
}

module.exports = { getModel, MODEL_MAP };
