import fs from "fs/promises";
import path from "path";
import { prisma } from "./db";
import sharp from "sharp";

/**
 * Zwraca tablicę reprezentująca zdjęcia zadania w formacie Base64.
 * Wyszukuje obrazy według konwencji {Chapter}-{TaskNumber}-{index}.jpg wewnątrz folderu public/tasks.
 */
export async function getTaskImagesAsBase64(
  chapterId: string,
  taskNumber: string
): Promise<string[]> {
  const imagesBase64: string[] = [];
  const tasksDir = path.join(process.cwd(), "public", "tasks");

  try {
    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId }
    });

    if (!chapter) return [];

    // Extract chapter number from title (e.g., "1. Bla bla" -> "1")
    const chapterNumber = chapter.title.split('.')[0].trim();
    const prefix = `${chapterNumber}-${taskNumber}-`;

    const files = await fs.readdir(tasksDir);
    const matchedFiles = files.filter(
      (file) => file.startsWith(prefix) && (file.endsWith(".jpg") || file.endsWith(".png") || file.endsWith(".jpeg"))
    );

    // Sort by index to maintain logic
    matchedFiles.sort((a, b) => {
      const getIndex = (f: string) => {
        const parts = f.replace(/\.[^/.]+$/, "").split("-");
        return parseInt(parts[parts.length - 1], 10);
      };
      return getIndex(a) - getIndex(b);
    });

    for (const file of matchedFiles) {
      const filePath = path.join(tasksDir, file);
      const data = await fs.readFile(filePath);

      // Kompresja obrazu przed wysłaniem do modelu z użyciem biblioteki sharp
      const compressedBuffer = await sharp(data)
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer();
      
      const base64 = compressedBuffer.toString("base64");
      
      imagesBase64.push(`data:image/jpeg;base64,${base64}`);
    }

    return imagesBase64;
  } catch (err) {
    console.error("Error reading tasks directory:", err);
    return [];
  }
}
