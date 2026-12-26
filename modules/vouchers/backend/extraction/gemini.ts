import { AppError } from '@farmer/shared';
import type { ReceiptExtractor, ExtractionRawResult } from './types.js';
import { buildExtractionPrompt, RECEIPT_RESPONSE_JSON_SCHEMA } from './prompt.js';

export interface GeminiClientLike {
  generate(input: { model: string; bytes: Buffer; mime: string; prompt: string }): Promise<string>;
}
export function createGeminiExtractor(opts: { model: string; client: GeminiClientLike; timeoutMs: number }): ReceiptExtractor {
  return {
    provider: 'gemini', model: opts.model,
    async extract({ bytes, mime }) {
      const text = await opts.client.generate({ model: opts.model, bytes, mime, prompt: buildExtractionPrompt() });
      if (!text.trim()) throw new AppError('AI_UNAVAILABLE', 'Empty response from Gemini');
      try { return JSON.parse(text) as ExtractionRawResult; }
      catch { throw new AppError('AI_UNAVAILABLE', 'Gemini returned invalid JSON'); }
    },
  };
}
export function createSdkGeminiClient(apiKey: string): GeminiClientLike {
  return {
    async generate({ model, bytes, mime, prompt }) {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data: bytes.toString('base64') } }, { text: prompt }] }],
        config: { responseMimeType: 'application/json', responseSchema: RECEIPT_RESPONSE_JSON_SCHEMA as never, temperature: 0 },
      });
      return response.text ?? '';
    },
  };
}
