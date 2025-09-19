import path from 'node:path';
import { extractFromEPUB } from './epub.js';
import { extractFromPDF } from './pdf.js';
import { extractFromPlainText } from './plain.js';

export async function extractParagraphs(filePath: string, mimeType?: string): Promise<string[]> {
  const normalizedMime = mimeType?.toLowerCase();

  if (normalizedMime?.includes('pdf') || path.extname(filePath).toLowerCase() === '.pdf') {
    return extractFromPDF(filePath);
  }

  if (normalizedMime?.includes('epub') || path.extname(filePath).toLowerCase() === '.epub') {
    return extractFromEPUB(filePath);
  }

  return extractFromPlainText(filePath);
}
