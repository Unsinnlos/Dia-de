import { promises as fs } from 'node:fs';

export async function extractFromPlainText(filePath: string): Promise<string[]> {
  const raw = await fs.readFile(filePath, 'utf-8');
  return raw
    .split(/\n{2,}/)
    .map((segment) => segment.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}
