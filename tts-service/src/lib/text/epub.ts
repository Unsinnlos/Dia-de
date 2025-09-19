import EPub from 'epub';

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function extractFromEPUB(filePath: string): Promise<string[]> {
  const book = new EPub(filePath);

  await new Promise<void>((resolve, reject) => {
    book.on('end', resolve);
    book.on('error', reject);
    book.parse();
  });

  const chapters: string[] = [];

  for (const { id } of book.flow) {
    if (!id) {
      continue;
    }
    const chapterHtml = await new Promise<string>((resolve, reject) => {
      book.getChapter(id, (error, text) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(text);
      });
    });

    const cleaned = stripHtml(chapterHtml);
    if (cleaned) {
      chapters.push(cleaned);
    }
  }

  return chapters;
}
