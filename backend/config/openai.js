const path = require('path');
const dotenv = require('dotenv');
const OpenAI = require('openai');

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_OPENAI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';

function refreshDevEnv() {
  if (process.env.NODE_ENV === 'development') {
    dotenv.config({
      path: path.resolve(__dirname, '../.env'),
      override: true,
    });
  }
}

/**
 * Resolve active AI provider configuration (OpenAI or Google Gemini OpenAI-compatible API).
 */
function resolveAIConfig() {
  refreshDevEnv();

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const apiKey = geminiKey || openaiKey;

  const isGeminiKey = Boolean(geminiKey) || apiKey.startsWith('AIza');
  const explicitBaseUrl = (process.env.OPENAI_BASE_URL || '').trim();
  const explicitModel = (process.env.OPENAI_MODEL || '').trim();

  return {
    apiKey,
    isGemini: isGeminiKey,
    baseURL: explicitBaseUrl || (isGeminiKey ? GEMINI_OPENAI_BASE_URL : undefined),
    model: explicitModel || (isGeminiKey ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL),
  };
}

function getOpenAIModel() {
  return resolveAIConfig().model;
}

function isOpenAIConfigured() {
  return Boolean(resolveAIConfig().apiKey);
}

/**
 * Create an OpenAI-compatible client (supports both OpenAI and Gemini API keys).
 */
function createOpenAIClient() {
  const { apiKey, baseURL } = resolveAIConfig();
  if (!apiKey) {
    const err = new Error('AI API key is not configured (set GEMINI_API_KEY or OPENAI_API_KEY).');
    err.statusCode = 503;
    throw err;
  }

  return new OpenAI({
    apiKey,
    ...(baseURL ? { baseURL } : {}),
    timeout: 25000,
    maxRetries: 1,
  });
}

module.exports = {
  DEFAULT_OPENAI_MODEL,
  DEFAULT_GEMINI_MODEL,
  GEMINI_OPENAI_BASE_URL,
  resolveAIConfig,
  getOpenAIModel,
  isOpenAIConfigured,
  createOpenAIClient,
};
