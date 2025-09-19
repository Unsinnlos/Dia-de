'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
const API_HOST = API_BASE.replace(/\/api$/, '');

const VOICES = ['Kore', 'Puck', 'Orin', 'Cove', 'Fable'];

interface JobPayload {
  jobId: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  progress?: {
    completed: number;
    total: number;
  };
  downloadUrl?: string;
  error?: string;
}

function formatProgress(progress?: JobPayload['progress']): string {
  if (!progress || progress.total === 0) {
    return 'Awaiting synthesis';
  }
  return `${progress.completed} / ${progress.total} chunks rendered`;
}

function computeDownloadUrl(pathname?: string): string | undefined {
  if (!pathname) {
    return undefined;
  }
  try {
    return new URL(pathname, `${API_HOST}/`).toString();
  } catch (error) {
    console.error('Failed to compute download URL', error);
    return undefined;
  }
}

export default function Page() {
  const [file, setFile] = useState<File | null>(null);
  const [voice, setVoice] = useState<string>(VOICES[0]);
  const [speed, setSpeed] = useState<number>(1);
  const [job, setJob] = useState<JobPayload | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const downloadUrl = useMemo(() => computeDownloadUrl(job?.downloadUrl), [job?.downloadUrl]);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!jobId) {
      return;
    }
    if (job?.status === 'completed' || job?.status === 'error') {
      return;
    }

    async function pollStatus() {
      try {
        const response = await fetch(`${API_BASE}/audiobooks/${jobId}`);
        if (!response.ok) {
          throw new Error(`Failed to fetch status (${response.status})`);
        }
        const payload: JobPayload = await response.json();
        setJob(payload);
      } catch (error: any) {
        console.error('Failed to poll job status', error);
      }
    }

    pollStatus();
    pollTimer.current = setInterval(pollStatus, 3000);

    return () => {
      if (pollTimer.current) {
        clearInterval(pollTimer.current);
        pollTimer.current = null;
      }
    };
  }, [jobId, job?.status]);

  const progressPercent = useMemo(() => {
    if (!job?.progress || !job.progress.total) {
      return 0;
    }
    return Math.round((job.progress.completed / job.progress.total) * 100);
  }, [job?.progress]);

  const canSubmit = Boolean(file) && !isSubmitting;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (!file) {
      setSubmitError('Please select an EPUB, PDF, or TXT file.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('voice', voice);
    formData.append('speed', String(speed));

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE}/audiobooks`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error ?? `Upload failed with status ${response.status}`);
      }

      const payload: JobPayload = await response.json();
      setJobId(payload.jobId);
      setJob(payload);
    } catch (error: any) {
      setSubmitError(error?.message ?? 'Unexpected error while starting synthesis.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    setJob(null);
    setJobId(null);
  }

  return (
    <main>
      <section>
        <header>
          <h1>Gemini Audiobook Studio</h1>
          <p>
            Upload DRM-free EPUB/PDF manuscripts and let Gemini 2.5 Flash Preview TTS narrate them as an MP3 audiobook. We
            automatically chunk the text, respect the free-tier rate limits, and keep you informed about progress.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field">
            <span>Source document</span>
            <input
              type="file"
              accept=".pdf,.epub,.txt"
              onChange={handleFileChange}
              required
            />
          </label>

          <div className="field-group">
            <label className="field">
              <span>Voice</span>
              <select value={voice} onChange={(event) => setVoice(event.target.value)}>
                {VOICES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Speed {speed.toFixed(2)}x</span>
              <input
                type="range"
                min="0.8"
                max="1.2"
                step="0.05"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
              />
            </label>
          </div>

          <button type="submit" disabled={!canSubmit} className="submit">
            {isSubmitting ? 'Uploading…' : 'Create audiobook'}
          </button>
        </form>

        {submitError && <p className="error">{submitError}</p>}

        {job && (
          <div className="status-card">
            <h2>Job status</h2>
            <p className={`status status-${job.status}`}>{job.status.toUpperCase()}</p>
            <p className="progress-label">{formatProgress(job.progress)}</p>
            <div className="progress-bar">
              <div className="progress-value" style={{ width: `${progressPercent}%` }} />
            </div>
            {job.error && <p className="error">{job.error}</p>}
            {downloadUrl && (
              <a className="download" href={downloadUrl} target="_blank" rel="noopener noreferrer">
                Download MP3
              </a>
            )}
          </div>
        )}

        <footer className="footnote">
          <p>
            Tip: For large novels use chapters or sections around 1.8k tokens per chunk to stay inside the 10k TPM free-tier
            budget. We automatically insert a conservative delay between synthesis calls to avoid rate-limit errors.
          </p>
        </footer>
      </section>

      <style jsx>{`
        h1 {
          margin: 0 0 0.75rem;
          font-size: clamp(2rem, 4vw, 2.6rem);
        }

        p {
          line-height: 1.6;
        }

        .form-grid {
          display: grid;
          gap: 1.5rem;
          margin-top: 2rem;
        }

        .field {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          font-weight: 600;
        }

        .field span {
          color: #475467;
          font-size: 0.95rem;
        }

        input[type='file'] {
          border: 1px dashed #cbd5f5;
          border-radius: 0.75rem;
          padding: 1rem;
          background: #f8f9ff;
        }

        select,
        input[type='range'] {
          border-radius: 0.75rem;
          border: 1px solid #cbd5f5;
          padding: 0.75rem;
          background: #fff;
          font-size: 1rem;
        }

        .field-group {
          display: grid;
          gap: 1.5rem;
        }

        @media (min-width: 768px) {
          .form-grid {
            grid-template-columns: 1fr 1fr;
            align-items: start;
          }

          .form-grid > .field:first-child {
            grid-column: span 2;
          }

          .field-group {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .submit {
            grid-column: span 2;
          }
        }

        .submit {
          border: none;
          background: linear-gradient(135deg, #6366f1, #4338ca);
          color: white;
          padding: 0.9rem 1.4rem;
          border-radius: 0.9rem;
          font-size: 1.05rem;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }

        .submit:disabled {
          cursor: not-allowed;
          opacity: 0.6;
          box-shadow: none;
        }

        .submit:not(:disabled):hover {
          transform: translateY(-1px);
          box-shadow: 0 12px 30px -16px rgba(79, 70, 229, 0.75);
        }

        .error {
          margin-top: 1rem;
          color: #dc2626;
          font-weight: 600;
        }

        .status-card {
          margin-top: 2.5rem;
          padding: 1.75rem;
          border-radius: 1.2rem;
          background: #f8f9ff;
          border: 1px solid rgba(99, 102, 241, 0.15);
        }

        .status {
          margin: 0.25rem 0 0.5rem;
          font-weight: 700;
          letter-spacing: 0.08em;
        }

        .status-processing {
          color: #7c3aed;
        }

        .status-pending {
          color: #2563eb;
        }

        .status-completed {
          color: #047857;
        }

        .status-error {
          color: #dc2626;
        }

        .progress-label {
          font-size: 0.9rem;
          color: #475467;
        }

        .progress-bar {
          margin-top: 0.75rem;
          height: 12px;
          background: rgba(79, 70, 229, 0.15);
          border-radius: 999px;
          overflow: hidden;
        }

        .progress-value {
          height: 100%;
          background: linear-gradient(135deg, #6366f1, #4f46e5);
          transition: width 0.4s ease;
        }

        .download {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          margin-top: 1.5rem;
          padding: 0.75rem 1.1rem;
          background: #1d4ed8;
          color: white;
          border-radius: 0.8rem;
          font-weight: 600;
          text-decoration: none;
        }

        .footnote {
          margin-top: 2.5rem;
          font-size: 0.9rem;
          color: #475467;
        }
      `}</style>
    </main>
  );
}
