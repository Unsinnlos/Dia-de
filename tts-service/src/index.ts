import cors from 'cors';
import express from 'express';
import path from 'node:path';

import { SERVER_HOST, SERVER_PORT, JOB_DATA_DIR } from './config.js';
import { createAudiobookRouter } from './routes/audiobooks.js';
import { JobManager } from './utils/job-manager.js';

const app = express();
const jobManager = new JobManager();

app.use(cors({ origin: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok', jobDir: path.resolve(JOB_DATA_DIR) });
});

app.use('/api', createAudiobookRouter(jobManager));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[GlobalError]', err);
  res.status(500).json({ error: err?.message ?? 'Internal server error.' });
});

app.listen(SERVER_PORT, SERVER_HOST, () => {
  console.log(`TTS service listening on http://${SERVER_HOST}:${SERVER_PORT}`);
});
