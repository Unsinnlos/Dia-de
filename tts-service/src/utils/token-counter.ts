import { ai } from '../lib/gemini.js';
import { DEFAULT_TTS_MODEL } from '../config.js';

export async function countTokens(text: string, model: string = DEFAULT_TTS_MODEL): Promise<number> {
  const res = await ai.models.countTokens({
    model,
    contents: [
      {
        role: 'user',
        parts: [{ text }],
      },
    ],
  } as any);

  const total = (res.totalTokens ?? res.total_tokens ?? 0) as number;
  return total;
}
