import path from 'node:path';

export const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
export const DEFAULT_TTS_MODEL = process.env.GEMINI_TTS_MODEL ?? 'gemini-2.5-flash-preview-tts';
export const DEFAULT_VOICE = process.env.GEMINI_TTS_VOICE ?? 'Kore';
export const TARGET_TOKENS_PER_CHUNK = Number(process.env.TARGET_TOKENS_PER_CHUNK ?? 1800);
export const MAX_RPM = Number(process.env.GEMINI_TTS_MAX_RPM ?? 3);
export const MAX_TPM = Number(process.env.GEMINI_TTS_MAX_TPM ?? 10000);
export const JOB_DATA_DIR = process.env.JOB_DATA_DIR ?? path.resolve(process.cwd(), 'data/jobs');
export const CHUNK_DELAY_MS = Number(process.env.TTS_CHUNK_DELAY_MS ?? 2200);
export const MAX_PARALLEL_JOBS = Number(process.env.MAX_PARALLEL_JOBS ?? 1);

export const SERVER_PORT = Number(process.env.PORT ?? 4000);
export const SERVER_HOST = process.env.HOST ?? '0.0.0.0';

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/epub+zip',
  'text/plain',
]);

export const SUPPORTED_VOICES = [
  'Kore',
  'Puck',
  'Orin',
  'Cove',
  'Fable',
];

export const SPEED_RANGE = {
  min: 0.8,
  max: 1.2,
};

export const MAX_FILE_SIZE_BYTES = Number(process.env.MAX_FILE_SIZE_BYTES ?? 80 * 1024 * 1024);
