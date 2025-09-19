import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';

import {
  ALLOWED_MIME_TYPES,
  DEFAULT_TTS_MODEL,
  JOB_DATA_DIR,
  MAX_FILE_SIZE_BYTES,
  SPEED_RANGE,
  SUPPORTED_VOICES,
} from '../config.js';
import { JobManager } from '../utils/job-manager.js';

const uploadDir = path.resolve(path.dirname(JOB_DATA_DIR), 'uploads');
await fs.mkdir(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || ['.pdf', '.epub', '.txt'].includes(path.extname(file.originalname).toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please upload a PDF, EPUB, or TXT file.'));
    }
  },
});

const creationSchema = z.object({
  voice: z.string().optional(),
  speed: z
    .preprocess((value) => (value === undefined ? undefined : Number(value)), z.number().min(SPEED_RANGE.min).max(SPEED_RANGE.max))
    .optional(),
  model: z.string().optional(),
});

const limiter = rateLimit({
  windowMs: 60_000,
  max: 2,
  standardHeaders: true,
  legacyHeaders: false,
});

export function createAudiobookRouter(jobManager: JobManager): express.Router {
  const router = express.Router();

  router.post('/audiobooks', limiter, upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded.' });
        return;
      }

      const validation = creationSchema.safeParse(req.body);
      if (!validation.success) {
        res.status(400).json({ error: validation.error.flatten() });
        return;
      }

      const { voice, speed, model } = validation.data;
      const selectedVoice = voice && SUPPORTED_VOICES.includes(voice) ? voice : SUPPORTED_VOICES[0];
      const job = await jobManager.createJob(file.path, file.originalname, {
        voice: selectedVoice,
        speed,
        model: model ?? DEFAULT_TTS_MODEL,
        mimeType: file.mimetype,
      });

      res.status(202).json({
        jobId: job.id,
        status: job.status,
        voice: job.voice,
        speed: job.speed,
        model: job.model,
      });
    } catch (error: any) {
      console.error('[POST /audiobooks] Failed to create job', error);
      res.status(500).json({ error: error?.message ?? 'Failed to create job.' });
    }
  });

  router.get('/audiobooks/:jobId', (req, res) => {
    const job = jobManager.getJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }

    res.json({
      jobId: job.id,
      status: job.status,
      progress: {
        completed: job.processedChunks,
        total: job.totalChunks,
      },
      voice: job.voice,
      speed: job.speed,
      model: job.model,
      error: job.error,
      downloadUrl: job.status === 'completed' ? `/audiobooks/${job.id}/download` : undefined,
      updatedAt: job.updatedAt,
    });
  });

  router.get('/audiobooks/:jobId/download', async (req, res) => {
    const job = jobManager.getJob(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }

    if (job.status !== 'completed' || !job.outputPath) {
      res.status(409).json({ error: 'Job is not yet completed.' });
      return;
    }

    res.download(job.outputPath, `${path.parse(job.originalName).name || job.id}.mp3`, (err) => {
      if (err) {
        console.error(`[Download] Failed for job ${job.id}`, err);
      }
    });
  });

  return router;
}
