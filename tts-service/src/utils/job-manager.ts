import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_TTS_MODEL,
  DEFAULT_VOICE,
  JOB_DATA_DIR,
  MAX_PARALLEL_JOBS,
  MAX_RPM,
  MAX_TPM,
} from '../config.js';
import { extractParagraphs } from '../lib/text/index.js';
import { buildChunks } from './chunk-builder.js';
import { concatToMp3, synthesizeChunk, throttleBetweenChunks } from './audio.js';
import { sleep } from './audio.js';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'error';

export interface JobRecord {
  id: string;
  status: JobStatus;
  createdAt: number;
  updatedAt: number;
  inputPath: string;
  originalName: string;
  mimeType?: string;
  voice: string;
  speed: number;
  model: string;
  totalChunks: number;
  processedChunks: number;
  outputPath?: string;
  error?: string;
  chunkPaths: string[];
}

export interface JobOptions {
  voice?: string;
  speed?: number;
  model?: string;
  mimeType?: string;
}

class FreeTierRateLimiter {
  private windowStart = Date.now();
  private requests = 0;
  private tokens = 0;

  async schedule(tokensRequired: number): Promise<void> {
    while (true) {
      const now = Date.now();
      if (now - this.windowStart >= 60_000) {
        this.windowStart = now;
        this.requests = 0;
        this.tokens = 0;
      }

      const withinRequestLimit = this.requests < MAX_RPM;
      const withinTokenLimit = this.tokens + tokensRequired <= MAX_TPM;

      if (withinRequestLimit && withinTokenLimit) {
        this.requests += 1;
        this.tokens += tokensRequired;
        return;
      }

      const waitFor = Math.max(100, 60_000 - (now - this.windowStart) + 50);
      await sleep(waitFor);
    }
  }
}

export class JobManager {
  private readonly jobs = new Map<string, JobRecord>();
  private readonly queue: string[] = [];
  private active = 0;
  private readonly rateLimiter = new FreeTierRateLimiter();

  constructor() {
    fs.mkdir(JOB_DATA_DIR, { recursive: true }).catch((error) => {
      console.warn(`[JobManager] Failed to create job directory: ${error.message}`);
    });
  }

  getJob(jobId: string): JobRecord | undefined {
    return this.jobs.get(jobId);
  }

  listJobs(): JobRecord[] {
    return Array.from(this.jobs.values());
  }

  async createJob(
    inputPath: string,
    originalName: string,
    options: JobOptions = {},
  ): Promise<JobRecord> {
    const id = randomUUID();
    const jobDir = path.join(JOB_DATA_DIR, id);
    const chunkDir = path.join(jobDir, 'chunks');
    const voice = options.voice ?? DEFAULT_VOICE;
    const speed = options.speed ?? 1;
    const model = options.model ?? DEFAULT_TTS_MODEL;

    await fs.mkdir(chunkDir, { recursive: true });

    const job: JobRecord = {
      id,
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      inputPath,
      originalName,
      mimeType: options.mimeType,
      voice,
      speed,
      model,
      totalChunks: 0,
      processedChunks: 0,
      chunkPaths: [],
      outputPath: path.join(jobDir, 'audiobook.mp3'),
    };

    this.jobs.set(id, job);
    this.queue.push(id);
    this.kick();

    return job;
  }

  private kick(): void {
    while (this.active < MAX_PARALLEL_JOBS && this.queue.length > 0) {
      const nextJobId = this.queue.shift();
      if (!nextJobId) {
        continue;
      }
      const job = this.jobs.get(nextJobId);
      if (!job) {
        continue;
      }
      this.active += 1;
      this.runJob(job).finally(() => {
        this.active = Math.max(0, this.active - 1);
        this.kick();
      });
    }
  }

  private async runJob(job: JobRecord): Promise<void> {
    job.status = 'processing';
    job.updatedAt = Date.now();

    try {
      const paragraphs = await extractParagraphs(job.inputPath, job.mimeType);
      const chunks = await buildChunks(paragraphs, job.model);
      job.totalChunks = chunks.length;
      job.updatedAt = Date.now();

      if (!chunks.length) {
        throw new Error('No textual content could be extracted from the uploaded file.');
      }

      const chunkDir = path.join(JOB_DATA_DIR, job.id, 'chunks');
      const chunkPaths: string[] = [];

      for (let index = 0; index < chunks.length; index += 1) {
        const chunk = chunks[index];
        await this.rateLimiter.schedule(chunk.tokenCount);
        const chunkPath = path.join(chunkDir, `chunk_${String(index).padStart(4, '0')}.wav`);
        await synthesizeChunk({
          text: chunk.text,
          outputPath: chunkPath,
          model: job.model,
          voice: job.voice,
          speed: job.speed,
        });
        chunkPaths.push(chunkPath);
        job.chunkPaths = chunkPaths;
        job.processedChunks = index + 1;
        job.updatedAt = Date.now();
        await throttleBetweenChunks();
      }

      await concatToMp3(chunkPaths, job.outputPath!);
      job.status = 'completed';
      job.updatedAt = Date.now();
    } catch (error: any) {
      job.status = 'error';
      job.error = error?.message ?? 'Unknown error';
      job.updatedAt = Date.now();
      console.error(`[JobManager] Job ${job.id} failed`, error);
    } finally {
      await this.safeRemove(job.inputPath);
    }
  }

  private async safeRemove(filePath?: string): Promise<void> {
    if (!filePath) {
      return;
    }
    try {
      await fs.unlink(filePath);
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        console.warn(`[JobManager] Failed to cleanup ${filePath}: ${error.message}`);
      }
    }
  }
}
