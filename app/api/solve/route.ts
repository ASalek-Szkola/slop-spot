import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getTaskImagesAsBase64 } from "@/lib/tasks";
import { AVAILABLE_MODELS } from "@/lib/models";

export async function POST(req: NextRequest) {
  try {
    const { chapterId, taskNumber, force, model } = await req.json();

    if (!chapterId || !taskNumber) {
      return NextResponse.json({ error: "Missing chapterId or taskNumber" }, { status: 400 });
    }

    const selectedModelId = model || "qwen3.5:0.8b";
    const selectedModel = AVAILABLE_MODELS.find(m => m.id === selectedModelId);
    const useThinking = selectedModel?.supportsThinking ?? false;

    // 1. Check if cachedAnswer exists in DB
    const task = await prisma.task.findUnique({
      where: {
        chapterId_taskNumber: {
          chapterId,
          taskNumber
        }
      }
    });

    if (task?.cachedAnswer && !force) {
      // Check cache hit -> Return cached answer immediately
      return new Response(task.cachedAnswer, {
        status: 200,
        headers: { "Content-Type": "text/plain" }
      });
    }

    // 2. Load images as base64
    const imagesBase64 = await getTaskImagesAsBase64(chapterId, taskNumber);
    const ollamaImages = imagesBase64.map((data: string) => data.split(",")[1]);

    // Provide the prompt request logic
    const promptText = `Jesteś doświadczonym nauczycielem matematyki i egzaminatorem, przygotowującym uczniów do polskiej matury na poziomie rozszerzonym. Przeanalizuj załączone zdjęcie (lub tekst), zidentyfikuj treść zadania i rozwiąż je KROK PO KROKU. BARDZO WAŻNE: Jeśli zadanie posiada podpunkty (np. a, b, c...), rozwiąż absolutnie WSZYSTKIE, nie pomijając żadnego.

Całość napisz w języku POLSKIM. Do strukturyzowania tekstu używaj Markdown, a do wszystkich wzorów, ułamków i równań używaj czystego LaTeX.

Wymagania dotyczące stylu i metodyki rozwiązania:
1. Metody licealne (poziom rozszerzony): Stosuj wyłącznie metody przewidziane w polskiej podstawie programowej dla liceum na poziomie rozszerzonym (np. wyłączanie przed nawias, twierdzenie o pierwiastkach wymiernych, schemat Hornera, wzory Viète'a). Unikaj metod z matematyki wyższej (np. reguła de L'Hospitala, macierze), chyba że zadanie tego wprost wymaga.
2. Komentarze słowne i tok rozumowania: Nie podawaj samych "suchych" równań. Pomiędzy przekształceniami wstawiaj jasne opisy, np. "Korzystamy ze wzoru skróconego mnożenia:", "Grupujemy wyrazy:", "Zauważmy, że...".
3. Dziedzina to podstawa: W zadaniach z równaniami, nierównościami czy funkcjami ułamkowymi i logarytmicznymi ZAWSZE rozpoczynaj od wyznaczenia dziedziny (założeń).
4. Dowody matematyczne: W zadaniach typu "Wykaż, że...", przeprowadzaj ścisły, logiczny dowód. Jasno uzasadniaj znaki wyrażeń. Dowód bezwzględnie kończ sformułowaniem "c.n.d.".
5. Wielomiany i nierówności: Przy rozwiązywaniu nierówności wyższego stopnia, określaj krotności pierwiastków i opisuj wnioski z tzw. "wężyka" znaków.
6. Rozpatrywanie przypadków: Jeśli zadanie tego wymaga (np. równania z wartością bezwzględną, zadania z parametrem), rozpisz precyzyjnie założenia dla każdego przypadku.
7. Przejrzystość: Wynik końcowy każdego podpunktu i całego zadania wyraźnie oznacz słowem "Odpowiedź:" lub "Odp:".

BARDZO WAŻNE: Twoje "myślenie" (thinking process) powinno być zwięzłe i celowe. Nie powtarzaj wielokrotnie tych samych kroków, definicji zadania ani tych samych fragmentów kodu/LaTeX w procesie myślenia. Przejdź do konkretnych obliczeń i odpowiedzi gdy tylko zidentyfikujesz właściwą metodę.`;

    // 3. Connect to local Ollama API
    // Dedicated AbortController for the Ollama connection.
    // Aborted on: Stop button (via ReadableStream cancel), page refresh, tab close, navigation
    const ollamaAbort = new AbortController();

    // Listen to the incoming request's signal — fires when client disconnects for ANY reason
    req.signal.addEventListener("abort", () => {
      ollamaAbort.abort();
    });

    const ollamaRes = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: selectedModelId,
        messages: [
          {
            role: "user",
            content: promptText,
            images: ollamaImages.length > 0 ? ollamaImages : undefined
          }
        ],
        think: useThinking,
        options: {
          num_keep: 0,
          num_ctx: 8192
        },
        stream: true
      }),
      signal: AbortSignal.any([
        ollamaAbort.signal,
        AbortSignal.timeout(600000) // 10 min timeout for slow GPU
      ])
    });

    if (!ollamaRes.ok) {
      throw new Error(`Ollama Error: ${ollamaRes.status} - ${await ollamaRes.text()}`);
    }

    // 4. Stream response to client and cache text on end
    const stream = ollamaRes.body;
    if (!stream) {
      return NextResponse.json({ error: "No stream body from Ollama" }, { status: 500 });
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    let fullResponse = "";
    let fullThinking = "";
    let buffer = "";
    let thinkingDone = false;

    // We use a simple protocol to separate thinking from content:
    // First we stream thinking prefixed with nothing special
    // Then we send a delimiter "%%THINKING_DONE%%" 
    // Then we stream the actual content

    let isControllerClosed = false;

    const customStream = new ReadableStream({
      async start(controller) {
        const reader = stream.getReader();

        const safeEnqueue = (data: string) => {
          if (isControllerClosed) return;
          try {
            controller.enqueue(encoder.encode(data));
          } catch (e) {
            isControllerClosed = true;
          }
        };

        const safeClose = () => {
          if (isControllerClosed) return;
          isControllerClosed = true;
          try {
            controller.close();
          } catch (e) { }
        };

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              // Flush any remaining buffer
              if (buffer.trim()) {
                try {
                  const parsed = JSON.parse(buffer);
                  if (parsed.message?.thinking) {
                    fullThinking += parsed.message.thinking;
                    safeEnqueue(parsed.message.thinking);
                  }
                  if (parsed.message?.content) {
                    if (!thinkingDone) {
                      thinkingDone = true;
                      safeEnqueue("%%THINKING_DONE%%");
                    }
                    fullResponse += parsed.message.content;
                    safeEnqueue(parsed.message.content);
                  }
                } catch (e) { }
              }
              safeClose();
              break;
            }

            // Parse Ollama JSON stream chunks
            const chunkStr = decoder.decode(value, { stream: true });
            buffer += chunkStr;
            const lines = buffer.split("\n");

            // Keep the last segment in the buffer because it might be incomplete
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (line.trim() === "") continue;
              try {
                const parsed = JSON.parse(line);

                // Helper for anti-loop check
                const checkLoop = (text: string, type: string) => {
                  if (!text || text.length < 100) return false;
                  
                  // Silnik słowny: 100-phrase window (limit 30)
                  const allPhrases = text.split(/[.!?\n\s,;]+/).map(l => l.trim()).filter(l => l.length >= 8);
                  const recentPhrases = allPhrases.slice(-100);
                  const counts: Record<string, number> = {};
                  for (const phrase of recentPhrases) {
                    counts[phrase] = (counts[phrase] || 0) + 1;
                    if (counts[phrase] >= 30) {
                      console.error(`SERVER ANTI-LOOP (${type}): Aborting stuck model!`);
                      return true;
                    }
                  }

                  // Silnik liniowy: 15 repetitions in last 30 lines
                  const allLines = text.split('\n').map(l => l.trim()).filter(l => l.length > 5);
                  const recentLines = allLines.slice(-30);
                  const lineCounts: Record<string, number> = {};
                  for (const line of recentLines) {
                    lineCounts[line] = (lineCounts[line] || 0) + 1;
                    if (lineCounts[line] >= 15) {
                      console.error(`SERVER ANTI-LOOP (${type} lines): Aborting stuck model!`);
                      return true;
                    }
                  }
                  return false;
                };

                // Ollama returns thinking in message.thinking field
                if (parsed.message?.thinking) {
                  fullThinking += parsed.message.thinking;
                  safeEnqueue(parsed.message.thinking);

                  if (checkLoop(fullThinking, "thinking")) {
                    ollamaAbort.abort();
                    safeEnqueue("%%SERVER_ABORT_LOOP%%");
                    safeClose();
                    return;
                  }
                }

                // Content comes in message.content field
                if (parsed.message?.content) {
                  if (!thinkingDone) {
                    thinkingDone = true;
                    safeEnqueue("%%THINKING_DONE%%");
                  }
                  fullResponse += parsed.message.content;
                  safeEnqueue(parsed.message.content);

                  if (checkLoop(fullResponse, "content")) {
                    ollamaAbort.abort();
                    safeEnqueue("%%SERVER_ABORT_LOOP%%");
                    safeClose();
                    return;
                  }
                }
              } catch (e) {
                // Should be rarer now that we buffer incomplete lines
                if (!isControllerClosed) {
                  console.error("Partial parse error:", e);
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
          // Save to database when done streaming
          try {
            await prisma.task.upsert({
              where: {
                chapterId_taskNumber: { chapterId, taskNumber }
              },
              update: {
                cachedAnswer: fullThinking ? (fullThinking + "%%THINKING_DONE%%" + fullResponse) : fullResponse
              },
              create: {
                chapterId: chapterId,
                taskNumber: taskNumber,
                cachedAnswer: fullThinking ? (fullThinking + "%%THINKING_DONE%%" + fullResponse) : fullResponse
              }
            });
          } catch (dbErr) {
            console.error("Failed caching task answer:", dbErr);
          }
        }
      },
      cancel() {
        isControllerClosed = true;
        // CRITICAL: abort the Ollama request so the GPU is freed for new requests
        ollamaAbort.abort();
      }
    });

    return new Response(customStream, {
      headers: {
        "Content-Type": "text/plain",
        "Cache-Control": "no-cache",
      }
    });

  } catch (error: any) {
    console.error("Solver route error:", error);
    return NextResponse.json({ error: error.message || "Solver error" }, { status: 500 });
  }
}
