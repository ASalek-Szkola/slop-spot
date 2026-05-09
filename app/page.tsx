import Link from "next/link";
import { prisma } from "@/lib/db";

export default async function HomePage() {
  const books = await prisma.book.findMany({
    include: {
      chapters: {
        include: {
           tasks: true
        }
      }
    }
  });

  return (
    <div className="min-h-screen bg-bg text-primary p-8 font-sans">
      <header className="mb-10">
        <h1 className="text-4xl font-bold block bg-gradient-to-r from-btn-primary to-secondary bg-clip-text text-transparent w-fit">SlopSpot</h1>
        <p className="text-secondary mt-2">Inteligentna platforma edukacyjna</p>
      </header>

      <main className="grid gap-8">
        {books.length === 0 && (
          <div className="p-8 text-center border-2 border-dashed border-separator rounded-xl">
            <p className="text-secondary mb-2">Brak książek w bazie.</p>
            <p className="text-sm font-light">Dodaj je używając Prisma Studio (npx prisma studio).</p>
          </div>
        )}
        {books.map((book: any) => (
          <div key={book.id} className="border border-cookie-border bg-cookie-bg p-6 md:p-8 rounded-[var(--radius-modal)] shadow-sm hover:shadow-md transition-shadow">
            <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
              <span className="w-8 h-8 rounded bg-bg flex items-center justify-center text-sm shadow-sm border border-separator">📚</span>
              {book.title}
            </h2>
            <div className="grid gap-6 ml-2 md:ml-6">
              {book.chapters.map((chapter: any) => (
                <div key={chapter.id} className="border-l-2 border-separator hover:border-secondary transition-colors pl-5">
                  <h3 className="text-lg font-semibold mb-3 text-secondary">{chapter.title}</h3>
                  <div className="flex flex-wrap gap-3">
                    {chapter.tasks.map((task: any) => {
                      const chapterNum = chapter.title.split('.')[0].trim();
                      return (
                        <Link 
                          key={task.id} 
                          href={`/tasks/${chapterNum}-${task.taskNumber}`}
                          className="px-5 py-2.5 bg-btn-secondary hover:bg-btn-secondary-hover text-btn-secondary-text rounded-[var(--radius-btn)] transition-all text-sm font-bold shadow-sm active:scale-95"
                        >
                          Zadanie {task.taskNumber}
                        </Link>
                      );
                    })}
                    {chapter.tasks.length === 0 && (
                      <span className="text-sm italic text-secondary/50">Brak zadań</span>
                    )}
                  </div>
                </div>
              ))}
              {book.chapters.length === 0 && <span className="text-sm italic text-secondary">Brak rozdziałów</span>}
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}
