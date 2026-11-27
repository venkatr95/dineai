import { colors } from "@dineai/config";

/** Shared visual recipes. Web maps these to Tailwind; native maps them to StyleSheet. */
export const recipes = {
  screen: {
    backgroundColor: colors.ivory,
    color: colors.ink,
  },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 28,
  },
  buttonPrimary: {
    backgroundColor: colors.coral,
    color: colors.white,
    borderRadius: 999,
    shadowColor: colors.coral,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  buttonSecondary: {
    backgroundColor: colors.plum,
    color: colors.white,
    borderRadius: 999,
    shadowColor: colors.plum,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  buttonGhost: {
    backgroundColor: "transparent",
    color: colors.plum,
    borderColor: colors.line,
    borderRadius: 999,
  },
  chip: {
    backgroundColor: colors.peach,
    color: colors.plum,
    borderRadius: 999,
  },
  match: {
    backgroundColor: colors.plum,
    color: colors.white,
  },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    color: colors.ink,
    borderRadius: 24,
    shadowColor: colors.plum,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
} as const;

export function matchTone(score: number): "high" | "mid" | "low" {
  if (score >= 85) return "high";
  if (score >= 70) return "mid";
  return "low";
}

export function matchLabel(score: number): string {
  return `${Math.round(score)}% match`;
}
