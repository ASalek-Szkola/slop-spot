"use client";

import { useEffect, useState, useRef } from "react";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import ThinkingUI from "@/components/ThinkingUI";
import { Sparkles, ChevronDown, RotateCcw, Cpu } from "lucide-react";

interface AIModel {
  id: string;
  name: string;
  description: string;
}

export default function ClientTaskView({
  chapterId,
  taskNumber
}: {
  chapterId: string;
  taskNumber: string;
}) {
  const [content, setContent] = useState("");
  const [thinking, setThinking] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [initiated, setInitiated] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [showThinking, setShowThinking] = useState(false);
  const [models, setModels] = useState<AIModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("qwen3.5:0.8b");
  
  const thinkingRef = useRef<HTMLDivElement>(null);

  // Fetch available models on mount
  useEffect(() => {
    fetch("/api/models")
      .then(res => res.json())
      .then((data: AIModel[]) => setModels(data))
      .catch(err => console.error("Failed to fetch models:", err));
  }, []);

  useEffect(() => {
    if (initiated) return;
    setInitiated(true);
    fetchSolution();
  }, [chapterId, taskNumber, initiated]);

  // Autoscroll for thinking block
  useEffect(() => {
    if (showThinking && thinkingRef.current) {
      thinkingRef.current.scrollTop = thinkingRef.current.scrollHeight;
    }
  }, [thinking, showThinking]);

  const stopGeneration = () => {
    if (abortController) {
      abortController.abort();
      setAbortController(null);
      setIsGenerating(false);
    }
  };

  const fetchSolution = async ({ force = false }: { force?: boolean } = {}) => {
    const controller = new AbortController();
    setAbortController(controller);
    setLoading(true);
    setIsGenerating(true);
    setError("");
    setContent("");
    setThinking("");
    setShowThinking(true);

    try {
      const response = await fetch("/api/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId, taskNumber, force, model: selectedModel }),
        signal: controller.signal
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || `Błąd serwera (Status: ${response.status})`);
      }

      if (!response.body) throw new Error("Lack of stream body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      setLoading(false); 

      let accumulated = "";
      let phase: 'thinking' | 'content' = 'thinking';
      let chunkCount = 0;
      let loopDetected = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        accumulated += chunk;
        chunkCount++;
        
        // Detect infinite loops (check every 50 chunks to reduce overhead)
        if (chunkCount % 50 === 0) {
          // Detect loops in CURRENT phase text
          let textToVerify = "";
          if (phase === 'thinking') {
             textToVerify = accumulated.split("%%THINKING_DONE%%")[0];
          } else {
             textToVerify = accumulated.split("%%THINKING_DONE%%").slice(1).join("");
          }

          if (textToVerify.length > 100) {
            // Silnik słowny: 100-phrase window (limit 30)
            const allPhrases = textToVerify.split(/[.!?\n\s,;]+/).map(l => l.trim()).filter(l => l.length >= 8);
            const recentPhrases = allPhrases.slice(-100);
            const counts: Record<string, number> = {};
            for (const phrase of recentPhrases) {
              counts[phrase] = (counts[phrase] || 0) + 1;
              if (counts[phrase] >= 30) {
                console.warn(`Infinite loop detected in ${phase}. Stopping.`);
                loopDetected = true;
                break;
              }
            }

            if (!loopDetected) {
              // Silnik liniowy: 15 repetitions in last 30 lines
              const allLines = textToVerify.split('\n').map(l => l.trim()).filter(l => l.length > 5);
              const recentLines = allLines.slice(-30);
              const lineCounts: Record<string, number> = {};
              for (const line of recentLines) {
                lineCounts[line] = (lineCounts[line] || 0) + 1;
                if (lineCounts[line] >= 15) {
                  console.warn(`Infinite loop detected in ${phase} (identical lines). Stopping.`);
                  loopDetected = true;
                  break;
                }
              }
            }
          }
        }

        if (loopDetected) {
          abortController?.abort();
          setIsGenerating(false);
          setShowThinking(false);
          setError("Wykryto zapętlenie modelu. Generowanie przerwane automatycznie.");
          break;
        }

        // Check for server-side abort signal
        if (accumulated.includes("%%SERVER_ABORT_LOOP%%")) {
          console.warn("Server-side anti-loop signal received.");
          setIsGenerating(false);
          setShowThinking(false);
          setError("Wykryto zapętlenie modelu. Generowanie przerwane automatycznie.");
          break;
        }

        // Check for delimiter
        if (phase === 'thinking' && accumulated.includes("%%THINKING_DONE%%")) {
          const parts = accumulated.split("%%THINKING_DONE%%");
          setThinking(parts[0].trim());
          setContent(parts.slice(1).join("").trim());
          setShowThinking(false);
          phase = 'content';
        } else if (phase === 'thinking') {
          setThinking(accumulated.trim());
        } else {
          // We're in content phase - extract everything after the delimiter
          const afterDelimiter = accumulated.split("%%THINKING_DONE%%").slice(1).join("").trim();
          setContent(afterDelimiter);
        }
      }
    } catch (err: any) {
      if (err.name === "AbortError") {
        console.log("Generation aborted by user");
        setShowThinking(false);
      } else {
        console.error(err);
        setError(err.message || "Wystąpił błąd podczas wczytywania rozwiązania.");
      }
    } finally {
      setLoading(false);
      setIsGenerating(false);
      setAbortController(null);
    }
  };

  const hasThoughtBox = thinking || (isGenerating && !content);

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Model Selector */}
      <div className="flex items-center gap-2">
        <Cpu size={14} className="text-[#a0a0a0]" />
        <select
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          disabled={isGenerating}
          className="bg-[#2a2a2a] text-[#e3e3e3] text-[13px] font-semibold rounded-[10px] px-3 py-[6px] border border-white/10 hover:border-white/20 focus:border-blue-500/50 focus:outline-none transition-colors appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed pr-7"
          style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23a0a0a0' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center' }}
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — {m.description}
            </option>
          ))}
        </select>
      </div>
      {/* Header & Stop Action */}
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xl font-bold flex items-center gap-2 m-0 text-primary">
          ✨ Rozwiązanie Krok po Kroku
        </h2>
        <div className="flex items-center gap-2">
          {isGenerating ? (
            <button 
              onClick={stopGeneration}
              className="px-4 py-[7px] bg-[#383838] hover:bg-[#484848] text-[#e3e3e3] rounded-[12px] text-[13px] font-semibold flex items-center gap-2 transition-all active:scale-95 border border-white/5 shadow-sm"
            >
              <svg className="animate-spin h-3.5 w-3.5 text-[#a0a0a0]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-30" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5"></circle>
                <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              Stop
            </button>
          ) : (
            <button 
              onClick={() => fetchSolution({ force: true })}
              disabled={loading}
              className="px-4 py-[7px] bg-[#383838] hover:bg-[#484848] text-[#e3e3e3] rounded-[12px] text-[13px] font-semibold flex items-center gap-2 transition-all active:scale-95 border border-white/5 shadow-sm"
            >
              <RotateCcw size={14} className="text-[#a0a0a0]" />
              {(content || thinking) ? "Regenerate" : "Solve"}
            </button>
          )}
        </div>
      </div>

      {/* Unified Google AI Studio Style Thinking Block */}
      {hasThoughtBox && (
        <div className="bg-[#1e1e1e] dark:bg-[#151515] rounded-xl border border-white/10 overflow-hidden shadow-sm mb-2 font-sans">
          <div className="px-4 py-2.5 flex items-center gap-2 text-[14px] font-semibold text-white/90 border-b border-white/5 bg-[#252525]">
            <Sparkles size={16} className={`text-blue-400 ${isGenerating && !thinking ? 'animate-pulse' : ''}`} />
            {isGenerating && (!thinking && loading) ? 'Uruchamianie modelu...' : 'Thoughts'}
          </div>
          
          {(thinking || isGenerating) && (
            <button 
              onClick={() => setShowThinking(!showThinking)}
              className="w-full flex items-center justify-between px-4 py-3 text-[13px] text-white/70 hover:bg-white/5 transition-colors text-left"
            >
              <span>{showThinking ? "Collapse model thoughts" : "Expand to view model thoughts"}</span>
              <ChevronDown size={14} className={`transition-transform duration-200 ${showThinking ? 'rotate-180' : ''}`} />
            </button>
          )}
          
          {showThinking && (
            <div 
              ref={thinkingRef}
              className="px-4 pb-4 pt-1 text-[13px] text-white/60 whitespace-pre-wrap leading-relaxed max-h-[400px] overflow-y-auto"
            >
              {!thinking && isGenerating ? (
                  <span className="flex gap-1 items-center">
                    Analizowanie zadania
                    <span className="flex gap-0.5 ml-1">
                      <span className="w-1 h-1 bg-white/60 rounded-full animate-bounce"></span>
                      <span className="w-1 h-1 bg-white/60 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></span>
                      <span className="w-1 h-1 bg-white/60 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></span>
                    </span>
                  </span>
              ) : thinking}
              {isGenerating && thinking && <span className="inline-block w-1.5 h-1.5 bg-white/60 ml-1 rounded-full animate-ping"></span>}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 p-4 rounded-[var(--radius-btn)] font-medium text-sm border border-red-200 dark:border-red-900/50">
          ⚠️ {error}
        </div>
      )}

      {content && (
        <div className="prose prose-slate max-w-none dark:prose-invert mt-2">
           <MarkdownRenderer content={content} />
        </div>
      )}

      {(!loading && !error && !content && !thinking) && (
        <div className="flex h-32 items-center justify-center text-secondary text-sm italic border-2 border-dashed border-separator rounded-xl">
          Brak odpowiedzi do wyświetlenia. Wgraj lub wybierz zdjęcia zadań z lewej strony.
        </div>
      )}
    </div>
  );
}
