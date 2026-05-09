import { NextResponse } from "next/server";

// Available models list (centralized on backend)
const AVAILABLE_MODELS = [
  { id: "qwen3.5:0.8b", name: "Qwen 3.5 0.8B", description: "Szybki, lekki" },
  { id: "qwen3.5:4b", name: "Qwen 3.5 4B", description: "Dokładniejszy, wolniejszy" },
];

export async function GET() {
  return NextResponse.json(AVAILABLE_MODELS);
}
