import { AppError } from '@farmer/shared';
import type { AppConfig, Logger } from '@farmer/core';
import type { ReceiptExtractor } from './types.js';
import { createGeminiExtractor, createSdkGeminiClient } from './gemini.js';
import { createFakeExtractor } from './fake.js';

export function createExtractorFromConfig(config: AppConfig, _logger: Logger): ReceiptExtractor {
  if (config.aiProvider === 'disabled') {
    return { provider: 'disabled', model: 'none', async extract() { throw new AppError('AI_DISABLED', 'AI extraction is disabled; use manual entry'); } };
  }
  if (config.aiProvider === 'fake') return createFakeExtractor();
  if (!config.geminiApiKey || !config.geminiModel) throw new AppError('AI_DISABLED', 'Gemini is not configured');
  return createGeminiExtractor({
    model: config.geminiModel,
    client: createSdkGeminiClient(config.geminiApiKey),
    timeoutMs: config.aiTimeoutMs,
  });
}
