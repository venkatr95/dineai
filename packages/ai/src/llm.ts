import { IntentSchema, type Intent, type Restaurant } from "@dineai/types";
import OpenAI from "openai";
import { z } from "zod";
import { explanationIsGrounded, type Explanation } from "./explain";

const MODEL = "gpt-4o-mini";

const SYSTEM = `You are a restaurant recommendation engine for DineAI.
Your goal is to satisfy explicit requirements, learned preferences, factual restaurant data, and current availability.
Never invent restaurant attributes.
Never claim availability unless it is included in the facts you are given.
Hard constraints must be respected.
When you write, be concise, mention two or three specific reasons, explain tradeoffs, and do not make unsupported claims.
Return structured JSON only.`;

function client(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

async function complete(system: string, user: string): Promise<string | null> {
  const ai = client();
  if (!ai) return null;
  try {
    const response = await ai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });
    return response.choices[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}

function readJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Model returned no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}

/**
 * Heuristic intent is the baseline. The model may fill or correct fields.
 * Scores are never taken from the model.
 */
export async function refineIntent(heuristic: Intent): Promise<{ intent: Intent; source: "heuristic" | "llm" }> {
  if (process.env.DINEAI_LLM_INTENT === "0") return { intent: heuristic, source: "heuristic" };
  const text = await complete(
    SYSTEM,
    `Extract dining intent from this request. Use null when the guest did not say.
Today's date in the request context is already resolved by the heuristic; keep date and time unless the words clearly contradict them.
Return JSON with keys: occasion, partySize, date, time, meal, budgetMin, budgetMax, cuisines, excludeCuisines, atmospheres, dietary, features, neighborhood, openLate, maxDistanceKm, cuisineHard.
Cuisines and atmospheres must use these ids when possible: italian, japanese, french, spanish, steak, mexican, vegetarian, indian, bavarian, asian, seafood, wine-bar, romantic, wine-focused, quiet, lively, business, elegant, casual, intimate, traditional.
Request: ${JSON.stringify(heuristic.rawQuery)}
Heuristic draft: ${JSON.stringify(heuristic)}`,
  );
  if (!text) return { intent: heuristic, source: "heuristic" };
  try {
    const parsed = IntentSchema.partial().parse({ ...heuristic, ...(readJson(text) as object), rawQuery: heuristic.rawQuery });
    const merged = IntentSchema.parse({
      ...heuristic,
      ...parsed,
      rawQuery: heuristic.rawQuery,
      cuisines: parsed.cuisines?.length ? parsed.cuisines : heuristic.cuisines,
      atmospheres: parsed.atmospheres?.length ? parsed.atmospheres : heuristic.atmospheres,
      dietary: parsed.dietary?.length ? parsed.dietary : heuristic.dietary,
    });
    return { intent: merged, source: "llm" };
  } catch {
    return { intent: heuristic, source: "heuristic" };
  }
}

const PolishSchema = z.object({
  summary: z.string().min(8).max(280),
  reasons: z.array(z.string().min(4).max(180)).min(1).max(3),
  tradeoffs: z.array(z.string().max(180)).max(2),
});

export async function polishExplanation(
  restaurant: Restaurant,
  explanation: Explanation,
  slotsAvailable: boolean,
  language: string = "en",
): Promise<Explanation> {
  if (process.env.DINEAI_LLM_EXPLANATIONS === "0") return explanation;
  const facts = {
    name: restaurant.name,
    cuisines: restaurant.cuisines,
    atmospheres: restaurant.atmospheres,
    features: restaurant.features,
    neighborhood: restaurant.neighborhood,
    spendMin: restaurant.typicalSpendMin,
    spendMax: restaurant.typicalSpendMax,
    slotsAvailable,
    reasons: explanation.reasons,
    tradeoffs: explanation.tradeoffs,
  };
  const text = await complete(
    SYSTEM,
    `Rewrite the recommendation copy so it sounds like a concierge. Use only the facts below. Do not add awards, ratings, or availability that is not in the facts.
Return JSON: {"summary": string, "reasons": string[1..3], "tradeoffs": string[0..2]}.
CRITICAL: You must write all 'reasons', 'tradeoffs', and 'summary' fields exclusively in the following language: ${language}
Facts: ${JSON.stringify(facts)}`,
  );
  if (!text) return explanation;
  try {
    const polished = PolishSchema.parse(readJson(text));
    const allowed = [restaurant.typicalSpendMin, restaurant.typicalSpendMax];
    const blob = [polished.summary, ...polished.reasons, ...polished.tradeoffs].join(" ");
    if (!explanationIsGrounded(blob, restaurant, allowed)) return explanation;
    if (!slotsAvailable && /available|table at|booked/i.test(blob)) return explanation;
    return polished;
  } catch {
    return explanation;
  }
}
