import { PrismaClient } from '@prisma/client';
import "dotenv/config";

const prisma = new PrismaClient();

const chapterConfig: Record<number, number> = {
  2: 143, // range(1, 144) is 1 to 143
  3: 287,
  4: 173,
  5: 113,
  6: 90,
  7: 155,
  8: 297,
};

async function main() {
  const book = await prisma.book.findFirst({
    where: { title: "Matematyka 2 - Poznać, zrozumieć" },
    include: { chapters: true },
  });

  if (!book) {
    console.error("Book not found! Seed the book first.");
    return;
  }

  // Sort chapters by title to match the numbering
  const sortedChapters = [...book.chapters].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));

  for (const [index, chapter] of sortedChapters.entries()) {
    const chapterNum = index + 1; // 1-indexed
    const taskCount = chapterConfig[chapterNum];

    if (taskCount) {
      console.log(`Seeding ${taskCount} tasks for Chapter ${chapterNum}: ${chapter.title}`);
      
      for (let i = 1; i <= taskCount; i++) {
        await prisma.task.upsert({
          where: {
            chapterId_taskNumber: {
              chapterId: chapter.id,
              taskNumber: i.toString(),
            }
          },
          update: {},
          create: {
            chapterId: chapter.id,
            taskNumber: i.toString(),
          },
        });
      }
    }
  }

  console.log("Task seeding complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
