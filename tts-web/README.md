# Dia Gemini TTS Web UI

A lightweight Next.js interface for the Dia audiobook pipeline. Users can upload EPUB/PDF/TXT documents, select a Gemini voice, tweak playback speed, and monitor synthesis progress. The UI polls the accompanying Express API and exposes the final MP3 once ready.

## Getting Started

```bash
cd tts-web
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL` to point at the Express service (defaults to `http://localhost:4000/api`).
