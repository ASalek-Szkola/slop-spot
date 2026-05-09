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
          <div key={book.id} className="border border-white/5 bg-[#1a1a1a] p-6 lg:p-10 rounded-[24px] shadow-2xl relative overflow-hidden transition-all hover:bg-[#1e1e1e]">
            {/* Background Accent */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-btn-primary/5 blur-[100px] pointer-events-none" />
            
            <h2 className="text-3xl font-bold mb-8 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-btn-primary to-secondary flex items-center justify-center text-xl shadow-lg ring-1 ring-white/20">
                📚
              </div>
              {book.title}
            </h2>

            <div className="space-y-10">
              {book.chapters.map((chapter: any) => {
                const chapterNum = chapter.title.split('.')[0].trim();
                
                // Natural Sort: Sort tasks by parsing taskNumber as integer
                const sortedTasks = [...chapter.tasks].sort((a, b) => {
                  const numA = parseInt(a.taskNumber.replace(/\D/g, '')) || 0;
                  const numB = parseInt(b.taskNumber.replace(/\D/g, '')) || 0;
                  return numA - numB;
                });

                return (
                  <div key={chapter.id} className="relative pl-8 border-l border-white/10 group">
                    <div className="absolute top-0 left-[-1px] w-[2px] h-6 bg-gradient-to-b from-btn-primary to-transparent" />
                    
                    <h3 className="text-xl font-semibold mb-5 text-[#e3e3e3] group-hover:text-btn-primary transition-colors">
                      {chapter.title}
                    </h3>

                    {sortedTasks.length > 0 ? (
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(50px,1fr))] gap-2.5">
                        {sortedTasks.map((task: any) => {
                          const isSolved = task.cachedAnswer && task.cachedAnswer.trim().length > 0;
                          return (
                            <Link 
                              key={task.id} 
                              href={`/tasks/${chapterNum}-${task.taskNumber}`}
                              title={`Zadanie ${task.taskNumber}`}
                              className={`
                                aspect-square flex items-center justify-center rounded-lg text-sm font-bold transition-all transform active:scale-90
                                ${isSolved 
                                  ? 'bg-btn-primary text-white shadow-[0_0_15px_rgba(var(--btn-primary-rgb),0.3)] hover:brightness-110' 
                                  : 'bg-white/5 text-[#a0a0a0] hover:bg-white/10 hover:text-white border border-white/5'
                                }
                              `}
                            >
                              {task.taskNumber}
                              {isSolved && (
                                <div className="absolute top-1 right-1 w-1.5 h-1.5 bg-white rounded-full" />
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm italic text-[#666]">Brak zadań w tym rozdziale</p>
                    )}
                  </div>
                );
              })}
              {book.chapters.length === 0 && (
                <p className="text-sm italic text-[#666] text-center py-4 border border-dashed border-white/5 rounded-xl">Brak rozdziałów</p>
              )}
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}
