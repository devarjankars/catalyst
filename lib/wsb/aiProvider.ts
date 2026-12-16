import type { Clarification } from "./types";

const questions = {
  product: "Which product is this for?",
  type: "What type of email is this?",
};

export async function getClarifyingQuestion(prompt: string, slot: Clarification["slot"]): Promise<string> {
  if (process.env.NODE_ENV === "development") {
    try {
      const response = await fetch("/api/wsb/clarify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.slice(0, 1000), slot }),
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) {
        const { question } = await response.json();
        if (typeof question === "string" && question.trim()) return question.trim();
      }
    } catch {
      // The option picker remains available if the local model is offline.
    }
  }
  return questions[slot];
}
