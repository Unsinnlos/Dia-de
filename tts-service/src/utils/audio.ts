import { promises as fs } from 'node:fs';
import path from 'node:path';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import wav from 'wav';

import { ai } from '../lib/gemini.js';
import { CHUNK_DELAY_MS, DEFAULT_TTS_MODEL, DEFAULT_VOICE } from '../config.js';

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

export interface SynthesisOptions {
  text: string;
  outputPath: string;
  model?: string;
  voice?: string;
  speed?: number;
}

function applySpeechDirection(text: string, speed?: number): string {
  if (!speed || Math.abs(speed - 1) < 0.05) {
    return text;
  }
  const percent = Math.round(Math.abs((speed - 1) * 100));
  const direction = speed > 1 ? 'faster' : 'slower';
  return `Please read the following text about ${percent}% ${direction} than neutral speaking speed while maintaining a clear and neutral narration.\n\n${text}`;
}

async function writeWavFile(buffer: Buffer, filePath: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const writer = new (wav.FileWriter as any)(filePath, {
      channels: 1,
      sampleRate: 24000,
      bitDepth: 16,
    });
    writer.on('finish', resolve);
    writer.on('error', reject);
    writer.write(buffer);
    writer.end();
  });
}

export async function synthesizeChunk({
  text,
  outputPath,
  model = DEFAULT_TTS_MODEL,
  voice = DEFAULT_VOICE,
  speed = 1,
}: SynthesisOptions): Promise<void> {
  const prompt = applySpeechDirection(text, speed);
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice },
        },
      },
    },
  } as any);

  const audioPart = response.candidates?.[0]?.content?.parts?.find((part: any) => part.inlineData?.data);
  if (!audioPart?.inlineData?.data) {
    throw new Error('Gemini response did not include audio data.');
  }

  const audioBuffer = Buffer.from(audioPart.inlineData.data, 'base64');
  await writeWavFile(audioBuffer, outputPath);
}

export async function concatToMp3(wavPaths: string[], outputPath: string): Promise<void> {
  if (!wavPaths.length) {
    throw new Error('No audio chunks available for concatenation.');
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    let command = ffmpeg();
    for (const input of wavPaths) {
      command = command.input(input);
    }

    command
      .on('error', reject)
      .on('end', () => resolve())
      .audioCodec('libmp3lame')
      .audioBitrate('128k')
      .mergeToFile(outputPath, path.dirname(outputPath));
  });
}

export async function sleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return;
  }
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function throttleBetweenChunks(): Promise<void> {
  await sleep(CHUNK_DELAY_MS);
}
