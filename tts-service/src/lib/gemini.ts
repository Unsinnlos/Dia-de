import { GoogleGenAI } from '@google/genai';
import { GEMINI_API_KEY } from '../config.js';

if (!GEMINI_API_KEY) {
  console.warn('[Gemini] GEMINI_API_KEY is not set. API requests will fail until it is configured.');
}

export const ai = new GoogleGenAI({
  apiKey: GEMINI_API_KEY ?? '',
});
