# Dia Gemini TTS Service

This service exposes a minimal REST API that converts long-form documents into narrated audiobooks using the Gemini 2.5 Flash Preview TTS model. It follows the architecture guidelines from the task prompt and enforces the free-tier rate limits by chunking input text, counting tokens, and serialising synthesis calls.

## Features

- Accepts PDF, EPUB, or plain-text uploads
- Extracts clean paragraphs from each format
- Counts tokens with the Gemini API and builds ~1.8k token chunks
- Sequentially synthesises WAV chunks with configurable voice and speed hints
- Respects free-tier 3 RPM / 10k TPM constraints with a token bucket limiter and inter-chunk throttling
- Merges WAV chunks into a single MP3 deliverable
- Exposes job progress and download endpoints for the front-end

## Getting Started

```bash
cd tts-service
npm install

# Development mode
npm run dev
```

Environment variables:

- `GEMINI_API_KEY` (required)
- `GEMINI_TTS_MODEL` (optional, defaults to `gemini-2.5-flash-preview-tts`)
- `GEMINI_TTS_VOICE` (optional voice override)
- `TARGET_TOKENS_PER_CHUNK` (defaults to 1800)
- `GEMINI_TTS_MAX_RPM` / `GEMINI_TTS_MAX_TPM` if you need to tighten rate controls

The server listens on `http://localhost:4000` by default and exposes the following endpoints under `/api`:

- `POST /api/audiobooks` – upload document + options, returns `jobId`
- `GET /api/audiobooks/:jobId` – retrieve status and progress
- `GET /api/audiobooks/:jobId/download` – fetch MP3 once completed

Generated artefacts live inside `tts-service/data/jobs`.
