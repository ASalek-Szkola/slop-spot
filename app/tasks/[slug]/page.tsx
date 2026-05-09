import fs from "fs/promises";
import path from "path";
import ClientTaskView from "./ClientTaskView";
import { prisma } from "@/lib/db";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

export default async function TaskPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [chapterNumStr, taskNumber] = slug.split('-');

  if (!chapterNumStr || !taskNumber) {
    return notFound();
  }

  // Find the chapter by title starting with "X."
  const chapter = await prisma.chapter.findFirst({
    where: { 
      title: { startsWith: `${chapterNumStr}.` } 
    },
    include: { book: true }
  });

  if (!chapter) {
    return notFound();
  }

  const chapterId = chapter.id;

  // Find images in public directory
  const tasksDir = path.join(process.cwd(), "public", "tasks");
  let imageUrls: string[] = [];
  try {
    const files = await fs.readdir(tasksDir);
    const prefix = `${chapterNumStr}-${taskNumber}-`;
    
    const matchedFiles = files.filter(
      (file) => file.startsWith(prefix) && (file.endsWith(".jpg") || file.endsWith(".png") || file.endsWith(".jpeg"))
    );
    // Sort
    matchedFiles.sort((a, b) => {
      const g = (f: string) => parseInt(f.replace(/\.[^/.]+$/, "").split("-").pop() || "0", 10);
      return g(a) - g(b);
    });
    
    imageUrls = matchedFiles.map(f => `/tasks/${f}`);
  } catch (err) {
    // If public/tasks does not exist, ignore
  }

  return (
    <div className="min-h-screen bg-bg text-primary p-4 md:p-8 font-sans">
      <nav className="mb-8 text-sm flex items-center gap-3 text-secondary">
        <Link href="/" className="flex items-center gap-1 hover:text-primary hover:bg-btn-secondary px-3 py-1.5 rounded-full transition-colors">
          <ArrowLeft size={16} /> Wróć
        </Link>
        <span className="text-separator hidden sm:inline">|</span>
        <span className="hidden sm:inline">{chapter.book?.title || "Książka"}</span>
        <span className="hidden sm:inline">›</span>
        <span className="hidden sm:inline">{chapter.title || "Rozdział"}</span>
        <span className="hidden sm:inline">›</span>
        <span className="font-semibold text-primary">Zadanie {taskNumber}</span>
      </nav>

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-6 items-start">
        {/* Left Col: Images */}
        <section className="bg-cookie-bg p-4 md:p-6 rounded-[var(--radius-modal)] border border-cookie-border w-full flex flex-col gap-4">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-2">
            🖼️ Zdjęcia z zadaniem
          </h2>
          {imageUrls.length > 0 ? (
             <div className="flex flex-col gap-4 items-center">
               {imageUrls.map(url => (
                 <img key={url} src={url} alt={`Zadanie ${taskNumber}`} className="rounded-md w-full max-w-lg object-contain shadow-sm border border-separator bg-bg" />
               ))}
             </div>
          ) : (
             <div className="p-8 text-center text-secondary border-2 border-dashed border-separator rounded-xl">
                Brak zdjęć dla tego zadania w /public/tasks/
             </div>
          )}
        </section>

        {/* Right Col: Solver View */}
        <section className="bg-cookie-bg p-4 md:p-6 rounded-[var(--radius-modal)] border border-cookie-border min-h-[50vh]">
           <ClientTaskView chapterId={chapterId} taskNumber={taskNumber} />
        </section>
      </div>
    </div>
  );
}
