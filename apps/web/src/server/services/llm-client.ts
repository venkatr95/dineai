/**
 * Thin LLM client wrapper for server-side services (not the AI package).
 * Uses the same XAI_API_KEY / grok model as the recommendation engine.
 */

import OpenAI from "openai";

const MODEL = "gpt-4o-mini";

function client(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

export async function isLLMAvailable(): Promise<boolean> {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function callLLM(prompt: string, maxTokens = 500): Promise<string> {
  const ai = client();
  if (!ai) throw new Error("LLM not configured");
  const response = await ai.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: "system",
        content:
          "You are DineAI, a polite and professional AI dining concierge. " +
          "Follow the user's instructions exactly. " +
          "Do not invent contact details, availability claims, or restaurant attributes.",
      },
      { role: "user", content: prompt },
    ],
  });
  return (response.choices[0]?.message?.content ?? "").trim();
}
