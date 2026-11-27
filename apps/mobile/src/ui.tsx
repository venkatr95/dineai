import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { api } from "./api";
import { useNav } from "./state";
import { useTheme } from "./theme";

const LANGS = [
  ["en", "English"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["fr", "Français"],
  ["zh", "中文"],
  ["hi", "हिन्दी"],
] as const;

/** Inline spinner — drop into any view. size defaults to 'large'. */
export function Spinner({ size = "large", color }: { size?: "small" | "large"; color?: string }) {
  const { activeColors } = useTheme();
  return (
    <ActivityIndicator
      size={size}
      color={color ?? activeColors.coral}
      accessibilityLabel="Loading"
    />
  );
}

/** Full-screen centred loader. Use while awaiting the first data fetch. */
export function ScreenLoader({ label }: { label?: string } = {}) {
  const { styles, activeColors } = useTheme();
  return (
    <View style={[styles.screen, styles.center, { gap: 16 }]}>
      <ActivityIndicator size="large" color={activeColors.coral} accessibilityLabel="Loading" />
      {label ? <Text style={styles.note}>{label}</Text> : null}
    </View>
  );
}

/** Skeleton placeholder card — mimics a list row while loading. */
export function SkeletonCard({ height = 80 }: { height?: number }) {
  const { activeColors } = useTheme();
  return (
    <View
      style={{
        height,
        borderRadius: 16,
        backgroundColor: activeColors.line,
        marginBottom: 12,
        opacity: 0.6,
      }}
    />
  );
}

export function Screen({ children }: { children: ReactNode }) {
  const { styles } = useTheme();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Back({ label = "Back", onPress }: { label?: string; onPress?: () => void }) {
  const { styles } = useTheme();
  const nav = useNav();
  return (
    <Pressable onPress={onPress ?? nav.back}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

function EyeIcon({ slashed, color }: { slashed: boolean; color: string }) {
  return (
    <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 20,
          height: 12,
          borderRadius: 10,
          borderWidth: 1.5,
          borderColor: color,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      {slashed ? (
        <View
          style={{
            position: "absolute",
            width: 22,
            height: 1.5,
            backgroundColor: color,
            transform: [{ rotate: "-35deg" }],
          }}
        />
      ) : null}
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  secure,
  keyboard,
  placeholder,
  multiline,
  capital,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  secure?: boolean;
  keyboard?: "email-address" | "numeric" | "phone-pad" | "default";
  placeholder?: string;
  multiline?: boolean;
  capital?: "none" | "words";
}) {
  const { styles, activeColors } = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.note}>{label}</Text>
      <View>
        <TextInput
          style={[styles.input, multiline ? { minHeight: 96, textAlignVertical: "top" } : null, secure ? { paddingRight: 44 } : null]}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={Boolean(secure) && !shown}
          autoCapitalize={capital ?? "none"}
          keyboardType={keyboard}
          placeholder={placeholder}
          placeholderTextColor={activeColors.muted}
          multiline={multiline}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? `Hide ${label}` : `Show ${label}`}
            onPress={() => setShown((current) => !current)}
            hitSlop={8}
            style={{ position: "absolute", right: 8, top: 0, bottom: 0, width: 36, alignItems: "center", justifyContent: "center" }}
          >
            <EyeIcon slashed={shown} color={activeColors.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Primary({
  label,
  onPress,
  disabled,
  compact,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { styles } = useTheme();
  return (
    <Pressable
      style={[styles.button, compact ? styles.buttonCompact : null, disabled ? { opacity: 0.6 } : null]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function Ghost({ label, onPress }: { label: string; onPress: () => void }) {
  const { styles } = useTheme();
  return (
    <Pressable style={styles.ghost} onPress={onPress}>
      <Text style={styles.ghostText}>{label}</Text>
    </Pressable>
  );
}

export function Secondary({ label, onPress }: { label: string; onPress: () => void }) {
  const { styles } = useTheme();
  return (
    <Pressable style={styles.secondary} onPress={onPress}>
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  const { styles, activeColors } = useTheme();
  return (
    <Pressable onPress={() => onChange(!value)} style={styles.checkRow}>
      <View style={[styles.checkBox, value ? { backgroundColor: activeColors.plum, borderColor: activeColors.plum } : null]}>
        {value ? <Text style={{ color: "#fff", fontSize: 12 }}>✓</Text> : null}
      </View>
      <Text style={[styles.small, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

export function MenuRow({ label, hint, onPress }: { label: string; hint?: string; onPress: () => void }) {
  const { styles } = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.menu}>
      <Text style={styles.menuText}>{label}</Text>
      <Text style={styles.note}>{hint ?? "›"}</Text>
    </Pressable>
  );
}

export function LanguagePicker() {
  const { i18n: current } = useTranslation();
  const { styles } = useTheme();
  const code = current.language.slice(0, 2);
  return (
    <View style={styles.chips}>
      {LANGS.map(([id, label]) => {
        const on = code === id;
        return (
          <Pressable
            key={id}
            onPress={() => {
              void i18n.changeLanguage(id);
              void SecureStore.setItemAsync("dineai_lang", id);
            }}
            style={[styles.chip, on ? styles.chipActive : null]}
          >
            <Text style={on ? styles.chipTextActive : styles.chipText}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ConsentBanner({ lift }: { lift: boolean }) {
  const { styles } = useTheme();
  const nav = useNav();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    SecureStore.getItemAsync("dineai_consent")
      .then((value) => {
        if (!value) setOpen(true);
      })
      .catch(() => setOpen(true));
  }, []);

  async function choose(granted: boolean) {
    await SecureStore.setItemAsync("dineai_consent", granted ? "all" : "essential");
    await api("/api/consent", { method: "POST", body: JSON.stringify({ kind: "cookies", granted }) }).catch(() => undefined);
    setOpen(false);
  }

  if (!open) return null;
  return (
    <View style={[styles.consent, { bottom: lift ? 96 : 16 }]}>
      <Text style={styles.consentText}>
        We use a single essential cookie to keep you signed in. Analytics stay on our server.
      </Text>
      <Pressable onPress={() => nav.push({ name: "cookies" })}>
        <Text style={[styles.footerLink, { textDecorationLine: "underline" }]}>Cookie details</Text>
      </Pressable>
      <View style={styles.row}>
        <Pressable onPress={() => void choose(false)} style={[styles.ghost, { backgroundColor: "transparent", borderColor: "rgba(255,255,255,0.25)" }]}>
          <Text style={styles.footerLink}>Essential only</Text>
        </Pressable>
        <Pressable onPress={() => void choose(true)} style={styles.button}>
          <Text style={styles.buttonText}>Accept</Text>
        </Pressable>
      </View>
    </View>
  );
}
