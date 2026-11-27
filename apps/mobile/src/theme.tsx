import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, StyleSheet, useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import { colors } from "@dineai/config";

export type Palette = {
  plum: string;
  coral: string;
  ivory: string;
  peach: string;
  ink: string;
  sage: string;
  muted: string;
  line: string;
  white: string;
  heading: string;
};

const light: Palette = {
  ...colors,
  heading: colors.plum,
};

const dark: Palette = {
  plum: "#321B35",
  coral: "#FF7D72",
  ivory: "#120E14",
  peach: "#3A2A44",
  ink: "#FFF8F4",
  sage: "#8FBF9C",
  muted: "#C4B6C0",
  line: "#3C3144",
  white: "#261C2E",
  heading: "#FFE7DC",
};

export type AppStyles = ReturnType<typeof makeStyles>;

type ThemeMode = "system" | "light" | "dark";

type ThemeValue = {
  isDark: boolean;
  mode: ThemeMode;
  toggleTheme: () => void;
  activeColors: Palette;
  styles: AppStyles;
};

const ThemeContext = createContext<ThemeValue | null>(null);
const serif = Platform.select({ ios: "Georgia", android: "serif", default: "serif" });

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.ivory },
    pad: { padding: 20, paddingBottom: 128, gap: 12 },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    brand: { fontFamily: serif, fontSize: 28, color: c.heading },
    h1: { fontFamily: serif, fontSize: 36, color: c.heading, letterSpacing: -0.6 },
    h2: { fontFamily: serif, fontSize: 28, color: c.heading },
    cardTitle: { fontFamily: serif, fontSize: 24, color: c.heading },
    body: { color: c.ink, fontSize: 16, lineHeight: 22 },
    small: { color: c.ink, fontSize: 14, lineHeight: 20 },
    note: { color: c.muted, fontSize: 14, lineHeight: 20 },
    error: { color: c.coral, fontSize: 14 },
    eyebrow: { color: c.coral, fontSize: 12, letterSpacing: 2, textTransform: "uppercase" },
    link: { color: c.heading, textDecorationLine: "underline", fontSize: 14 },
    input: {
      backgroundColor: c.white,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 12,
      minHeight: 48,
      color: c.ink,
      fontSize: 16,
    },
    button: { backgroundColor: c.coral, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center" },
    buttonCompact: { alignSelf: "flex-end", paddingHorizontal: 20 },
    buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
    ghost: { borderRadius: 999, borderWidth: 1, borderColor: c.line, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: c.white },
    ghostText: { color: c.heading, fontSize: 14 },
    secondary: { backgroundColor: c.plum, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
    secondaryText: { color: "#fff", fontSize: 14, fontWeight: "600" },
    card: {
      backgroundColor: c.white,
      borderRadius: 28,
      padding: 16,
      gap: 6,
      borderColor: c.line,
      borderWidth: 1,
      overflow: "hidden",
      shadowColor: "#321B35",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.12,
      shadowRadius: 18,
      elevation: 2,
    },
    cardFlush: { padding: 0 },
    match: {
      alignSelf: "flex-start",
      backgroundColor: c.plum,
      color: "#fff",
      overflow: "hidden",
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      fontSize: 13,
    },
    photo: { height: 220, width: "100%", backgroundColor: c.peach },
    photoBadge: {
      position: "absolute",
      left: 16,
      top: 16,
      backgroundColor: c.plum,
      color: "#fff",
      overflow: "hidden",
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      fontSize: 13,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      backgroundColor: c.white,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: c.line,
    },
    chipFill: { backgroundColor: c.peach, borderColor: c.peach },
    chipOn: { backgroundColor: c.coral, borderColor: c.coral },
    chipActive: { backgroundColor: c.plum, borderColor: c.plum },
    chipSage: { backgroundColor: c.sage, borderColor: c.sage },
    chipText: { color: c.heading, fontSize: 14 },
    chipInk: { color: "#321B35", fontSize: 14 },
    chipTextActive: { color: "#fff", fontSize: 14 },
    tabs: {
      position: "absolute",
      left: 12,
      right: 12,
      bottom: 10,
      flexDirection: "row",
      backgroundColor: c.white,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: 28,
      paddingBottom: 6,
      paddingTop: 4,
      shadowColor: "#321B35",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
      elevation: 6,
    },
    tab: { flex: 1, alignItems: "center", paddingVertical: 12 },
    tabLabel: { color: c.muted, fontSize: 12 },
    tabOn: { color: c.coral, fontWeight: "700" },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
    between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    composer: {
      backgroundColor: c.white,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: 28,
      padding: 12,
      gap: 4,
      shadowColor: "#321B35",
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.16,
      shadowRadius: 24,
      elevation: 4,
    },
    composerInput: { minHeight: 88, fontSize: 18, color: c.ink, textAlignVertical: "top" },
    locationInput: { fontSize: 14, color: c.heading, paddingVertical: 8 },
    divider: { height: 1, backgroundColor: c.line },
    menu: {
      backgroundColor: c.white,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderWidth: 1,
      borderColor: c.line,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    menuText: { color: c.heading, fontSize: 16 },
    checkRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    checkBox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.white,
    },
    barTrack: { height: 8, borderRadius: 999, backgroundColor: c.line, overflow: "hidden" },
    banner: { backgroundColor: "#FFE7DC", color: "#321B35", textAlign: "center", fontSize: 12, paddingVertical: 8, paddingHorizontal: 16 },
    themeBar: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 16, paddingTop: 4, paddingBottom: 2 },
    themePill: { borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 12, paddingVertical: 6 },
    themePillText: { color: c.heading, fontSize: 13, fontWeight: "600" },
    overlay: { flex: 1, backgroundColor: "rgba(50,27,53,0.4)", justifyContent: "flex-end", padding: 16 },
    sheet: { backgroundColor: c.white, borderRadius: 28, padding: 20, gap: 12, maxHeight: "92%" },
    footer: { backgroundColor: c.plum, padding: 20, gap: 16, marginHorizontal: -20, marginBottom: -128 },
    footerTitle: { fontFamily: serif, fontSize: 28, color: "#fff" },
    footerText: { color: "#ffe7dc", fontSize: 14, lineHeight: 20 },
    footerLink: { color: "#ffe7dc", fontSize: 14 },
    hero: { backgroundColor: c.plum, borderRadius: 32, padding: 20, gap: 8 },
    heroKicker: { color: c.coral, fontSize: 12, letterSpacing: 2, textTransform: "uppercase" },
    heroTitle: { fontFamily: serif, fontSize: 40, color: "#fff" },
    heroBody: { color: "#ffe7dc", fontSize: 14, lineHeight: 20 },
    heroSlot: { backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
    heroSlotText: { color: "#fff", fontSize: 14 },
    budget: { borderRadius: 24, paddingVertical: 22, paddingHorizontal: 8, backgroundColor: c.white, alignItems: "center", width: "47%", borderWidth: 1, borderColor: c.line },
    budgetOn: { backgroundColor: c.plum, borderColor: c.plum },
    consent: { position: "absolute", left: 12, right: 12, backgroundColor: c.plum, borderRadius: 24, padding: 16, gap: 12 },
    consentText: { color: "#ffe7dc", fontSize: 13, lineHeight: 18 },
    hidden: { display: "none" },
    stack: { flex: 1 },
  });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    SecureStore.getItemAsync("dineai_theme")
      .then((saved) => {
        if (saved === "light" || saved === "dark" || saved === "system") setMode(saved);
      })
      .catch(() => undefined);
  }, []);

  const isDark = mode === "dark" || (mode === "system" && system === "dark");
  const activeColors = isDark ? dark : light;
  const styles = useMemo(() => makeStyles(activeColors), [activeColors]);
  const toggleTheme = useCallback(() => {
    const next: ThemeMode = isDark ? "light" : "dark";
    setMode(next);
    void SecureStore.setItemAsync("dineai_theme", next);
  }, [isDark]);

  const value = useMemo(
    () => ({ isDark, mode, toggleTheme, activeColors, styles }),
    [isDark, mode, toggleTheme, activeColors, styles],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("Theme is unavailable.");
  return value;
}
