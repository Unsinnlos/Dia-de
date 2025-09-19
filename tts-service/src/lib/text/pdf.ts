import { promises as fs } from 'node:fs';
import pdfParse from 'pdf-parse';

export async function extractFromPDF(filePath: string): Promise<string[]> {
  const file = await fs.readFile(filePath);
  const pdfData = await pdfParse(file);
  const pages = pdfData.text.split('\f');

  return pages
    .map((page) =>
      page
        .replace(/\-\n/g, '')
        .replace(/\s+\n/g, '\n')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}
