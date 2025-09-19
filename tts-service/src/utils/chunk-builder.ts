import { DEFAULT_TTS_MODEL, TARGET_TOKENS_PER_CHUNK } from '../config.js';
import { countTokens } from './token-counter.js';

export interface TextChunk {
  text: string;
  tokenCount: number;
}

function sentenceSplit(paragraph: string): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) {
    return [];
  }

  try {
    const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
    const sentences: string[] = [];
    for (const segment of segmenter.segment(trimmed)) {
      const sentence = segment.segment.trim();
      if (sentence) {
        sentences.push(sentence);
      }
    }
    if (sentences.length) {
      return sentences;
    }
  } catch (err) {
    // Intl.Segmenter not available – fall back to regex split
  }

  return trimmed
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function handleLongParagraph(
  paragraph: string,
  model: string,
  chunks: TextChunk[],
  targetTokens: number,
): Promise<void> {
  const sentences = sentenceSplit(paragraph);
  if (!sentences.length) {
    const tokenCount = await countTokens(paragraph, model);
    chunks.push({ text: paragraph, tokenCount });
    return;
  }

  let sentenceBuffer: string[] = [];
  let bufferTokens = 0;

  for (const sentence of sentences) {
    const candidate = sentenceBuffer.length ? `${sentenceBuffer.join(' ')} ${sentence}` : sentence;
    const tokenCount = await countTokens(candidate, model);

    if (tokenCount > targetTokens) {
      if (sentenceBuffer.length) {
        chunks.push({ text: sentenceBuffer.join(' '), tokenCount: bufferTokens });
        sentenceBuffer = [];
        bufferTokens = 0;
      }

      const sentenceTokens = await countTokens(sentence, model);
      if (sentenceTokens > targetTokens) {
        chunks.push({ text: sentence, tokenCount: sentenceTokens });
      } else {
        sentenceBuffer = [sentence];
        bufferTokens = sentenceTokens;
      }
      continue;
    }

    sentenceBuffer.push(sentence);
    bufferTokens = tokenCount;
  }

  if (sentenceBuffer.length) {
    chunks.push({ text: sentenceBuffer.join(' '), tokenCount: bufferTokens });
  }
}

export async function buildChunks(
  paragraphs: string[],
  model: string = DEFAULT_TTS_MODEL,
  targetTokens: number = TARGET_TOKENS_PER_CHUNK,
): Promise<TextChunk[]> {
  const chunks: TextChunk[] = [];
  let buffer: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      continue;
    }

    const candidate = buffer.length ? `${buffer.join('\n\n')}\n\n${trimmed}` : trimmed;
    const tokenEstimate = await countTokens(candidate, model);

    if (!buffer.length && tokenEstimate > targetTokens) {
      await handleLongParagraph(trimmed, model, chunks, targetTokens);
      buffer = [];
      continue;
    }

    if (tokenEstimate > targetTokens) {
      if (buffer.length) {
        const text = buffer.join('\n\n');
        const tokenCount = await countTokens(text, model);
        chunks.push({ text, tokenCount });
        buffer = [];
      }

      await handleLongParagraph(trimmed, model, chunks, targetTokens);
      buffer = [];
      continue;
    }

    buffer.push(trimmed);
  }

  if (buffer.length) {
    const text = buffer.join('\n\n');
    const tokenCount = await countTokens(text, model);
    chunks.push({ text, tokenCount });
  }

  return chunks;
}
