export default function ThinkingUI() {
  return (
    <div className="flex items-center gap-2 p-4 bg-separator rounded-[var(--radius-modal)] text-secondary w-fit animate-pulse">
      <div className="w-2 h-2 rounded-full bg-secondary animate-bounce [animation-delay:-0.3s]"></div>
      <div className="w-2 h-2 rounded-full bg-secondary animate-bounce [animation-delay:-0.15s]"></div>
      <div className="w-2 h-2 rounded-full bg-secondary animate-bounce"></div>
      <span className="text-sm font-medium ml-2">Analizowanie zadania...</span>
    </div>
  );
}
