# Gemini Flash Preview Audiobook Pipeline

This repository now ships a Node.js/Next.js stack that wraps the Dia/Gemini TTS workflow described in the specification. The goal is to stay within the free-tier limits of `gemini-2.5-flash-preview-tts` while providing an end-to-end audiobook builder.

## High-Level Overview

- **Backend** – `tts-service/` is an Express + TypeScript API. It accepts EPUB/PDF/TXT uploads, extracts text, chunks content using the Gemini token counter, synthesises WAV snippets sequentially, and joins them into a final MP3.
- **Frontend** – `tts-web/` is a Next.js App Router project. It exposes an upload form, lets users pick a prebuilt Gemini voice and speed hint, then polls the backend for progress and exposes the MP3 download link once finished.

## Request Lifecycle

1. **Upload** – `POST /api/audiobooks` stores the file via Multer, validates options (voice/speed/model), and enqueues a job. A lightweight rate limiter keeps uploads to ~2/min per client.
2. **Text Extraction** – `JobManager` inspects MIME/extension and dispatches to the appropriate extractor:
   - PDF → `pdf-parse` (`extractFromPDF`)
   - EPUB → `epub` (`extractFromEPUB`)
   - TXT → newline-split plain text (`extractFromPlainText`)
3. **Chunking** – The paragraphs are grouped until ~1.8k tokens per chunk (`buildChunks`). Long paragraphs are sentence-segmented with `Intl.Segmenter` (fallback regex) to avoid slicing mid-sentence.
4. **Synthesis** – Each chunk is handed to Gemini via `generateContent` with `responseModalities: ['AUDIO']`. A speed hint is prepended to the prompt when the slider deviates from 1.0x.
5. **Rate Compliance** – A token-bucket limiter ensures ≤3 RPM and ≤10k TPM, paired with a 2.2s sleep between chunks (`throttleBetweenChunks`).
6. **Assembly** – WAV chunks are accumulated in `data/jobs/<id>/chunks` and merged to MP3 with `fluent-ffmpeg`.
7. **Progress & Delivery** – `GET /api/audiobooks/:jobId` surfaces chunk counts/status; `GET /api/audiobooks/:jobId/download` streams the MP3.

## Frontend Flow

- Polls `/api/audiobooks/:jobId` every 3s until the job resolves.
- Presents a status badge, chunk counter, and progress bar.
- Exposes a download link derived from the backend URL once synthesis is complete.
- Copy hints explain the free-tier constraints (1.8k token chunks, 3 RPM / 10k TPM).

## Running Locally

1. Start the backend:
   ```bash
   cd tts-service
   npm install
   GEMINI_API_KEY=your-key npm run dev
   ```
2. Start the frontend (default API base `http://localhost:4000/api`):
   ```bash
   cd tts-web
   npm install
   npm run dev
   ```

Both projects can be deployed independently (e.g., Express on a Node server, Next.js via Vercel) as long as the environment variables point to the same API base.
