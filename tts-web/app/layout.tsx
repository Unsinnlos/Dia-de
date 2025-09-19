import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dia Gemini TTS Demo',
  description: 'Upload EPUB/PDF and convert them into audiobooks with Gemini TTS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
