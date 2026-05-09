export interface AIModel {
  id: string;
  name: string;
  description: string;
  supportsThinking: boolean;
}

export const AVAILABLE_MODELS: AIModel[] = [
  { id: "qwen3.5:0.8b", name: "Qwen 3.5 0.8B", description: "Debil, najszybszy", supportsThinking: true },
  { id: "qwen3.5:2b", name: "Qwen 3.5 2B", description: "Debil, wolniejszy", supportsThinking: true },
  { id: "qwen3.5:4b", name: "Qwen 3.5 4B", description: "Debil, najwolniejszy", supportsThinking: true },
  { id: "qwen2.5vl:3b", name: "Qwen 2.5 VL 3B", description: "Majster od obrazów", supportsThinking: false },
];
