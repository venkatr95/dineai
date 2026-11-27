import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ATMOSPHERES, BUDGET_TIERS, CUISINES, DIETS } from "@dineai/config";
import { ApiError, api, setToken } from "../api";
import { tokenFromLink } from "../format";
import { useSession } from "../state";
import type { User } from "../types";
import { useTheme } from "../theme";
import { Back, Check, Field, Primary, Screen } from "../ui";

export function AuthScreen({ initialMode }: { initialMode?: "login" | "signup" }) {
  const { t } = useTranslation();
  const { styles } = useTheme();
  const { enter } = useSession();
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">(initialMode === "signup" ? "signup" : "login");
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [hint, setHint] = useState<{ email: string; password: string } | null>(null);
  const [authMode, setAuthMode] = useState("demo");

  useEffect(() => {
    api<{ mode: string; demoHint: { email: string; password: string } | null }>("/api/health")
      .then((health) => {
        setHint(health.demoHint);
        setAuthMode(health.mode);
      })
      .catch(() => undefined);
  }, []);

  const title =
    mode === "login" ? t("auth.welcome_back") : mode === "signup" ? t("auth.know_taste") : mode === "forgot" ? "Reset your password." : "Choose a new password.";

  async function submit() {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "forgot") {
        const result = await api<{ devLink: string | null }>("/api/auth/forgot", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        const token = tokenFromLink(result.devLink);
        if (token) {
          setResetToken(token);
          setMode("reset");
          setNotice("Email delivery is not configured, so you can choose a new password here.");
        } else {
          setNotice(result.devLink ? `Reset link: ${result.devLink}` : "If that account exists, a reset email is on the way.");
        }
        return;
      }
      if (mode === "reset") {
        await api("/api/auth/reset", { method: "POST", body: JSON.stringify({ token: resetToken, password }) });
        setMode("login");
        setNotice("Password saved. Sign in with it.");
        setPassword("");
        return;
      }
      if (mode === "signup") {
        const created = await api<{ devLink: string | null; token: string | null }>("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            fullName,
            referralCode: referralCode.trim() || undefined,
            marketingConsent: marketing,
          }),
        });
        if (created.token) {
          await setToken(created.token);
          const me = await api<{ user: User | null }>("/api/auth/me");
          if (me.user) enter(me.user);
          return;
        }
        const token = tokenFromLink(created.devLink);
        if (!token) {
          setNotice("Check your email to confirm the account, then sign in.");
          return;
        }
        const verified = await api<{ token: string; user: User }>("/api/auth/verify", {
          method: "POST",
          body: JSON.stringify({ token }),
        });
        await setToken(verified.token);
        enter(verified.user);
        return;
      }
      const result = await api<{ token: string | null; user: User | null }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!result.token || !result.user) {
        setError("Confirm your email before signing in.");
        return;
      }
      await setToken(result.token);
      enter(result.user);
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  async function magic() {
    setPending(true);
    setError(null);
    try {
      const result = await api<{ devLink: string | null }>("/api/auth/magic", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setNotice(result.devLink ? `Sign-in link: ${result.devLink}` : "If that account exists, a sign-in email is on the way.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not send the link.");
    } finally {
      setPending(false);
    }
  }

  async function google() {
    setPending(true);
    setError(null);
    try {
      const result = await api<{ url: string }>("/api/auth/google", { method: "POST" });
      await Linking.openURL(result.url);
      setNotice("Google sign-in continues in the browser, then you can return and sign in.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Google sign-in is unavailable.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.brand}>DineAI</Text>
      <Text style={styles.h1}>{title}</Text>
      {mode === "signup" ? <Field label={t("auth.name")} value={fullName} onChangeText={setFullName} capital="words" /> : null}
      {mode !== "reset" ? <Field label={t("auth.email")} value={email} onChangeText={setEmail} keyboard="email-address" /> : null}
      {mode !== "forgot" ? (
        <Field label={mode === "reset" ? "New password" : t("auth.password")} value={password} onChangeText={setPassword} secure />
      ) : null}
      {mode === "signup" ? (
        <>
          <Field label="Referral code" value={referralCode} onChangeText={setReferralCode} />
          <Check label="Occasional notes about new cities. Never sold." value={marketing} onChange={setMarketing} />
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.small}>{notice}</Text> : null}
      <Primary
        label={pending ? t("auth.one_moment") : mode === "login" ? t("auth.sign_in") : mode === "signup" ? t("auth.create_account") : mode === "reset" ? "Save password" : "Send link"}
        onPress={() => void submit()}
        disabled={pending}
      />
      {mode === "login" ? (
        <Pressable onPress={() => void magic()}>
          <Text style={styles.link}>Email me a sign-in link</Text>
        </Pressable>
      ) : null}
      {mode === "login" && authMode === "supabase" ? <Primary label="Continue with Google" onPress={() => void google()} /> : null}
      {hint ? (
        <View style={[styles.chip, styles.chipFill]}>
          <Text style={styles.small}>
            Local demo admin: {hint.email} · {hint.password}
          </Text>
        </View>
      ) : null}
      <View style={styles.between}>
        <Pressable onPress={() => setMode(mode === "login" ? "signup" : "login")}>
          <Text style={styles.link}>{mode === "login" ? t("auth.create_account") : t("auth.already_have")}</Text>
        </Pressable>
        {mode === "login" ? (
          <Pressable onPress={() => setMode("forgot")}>
            <Text style={styles.link}>Forgot password</Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

const steps = ["Taste", "Cuisines", "Atmosphere", "Budget", "Ready"];

export function OnboardingScreen() {
  const { styles } = useTheme();
  const { user, enter, pendingQuery } = useSession();
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [disliked, setDisliked] = useState<string[]>([]);
  const [atmospheres, setAtmospheres] = useState<string[]>([]);
  const [tier, setTier] = useState(3);
  const [dietary, setDietary] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  function toggle(list: string[], id: string, set: (next: string[]) => void) {
    set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  async function finish() {
    const budget = tier === 1 ? [0, 25] : tier === 2 ? [25, 45] : tier === 3 ? [45, 85] : [85, 160];
    try {
      await api("/api/preferences", {
        method: "PUT",
        body: JSON.stringify({
          fullName,
          city: "Munich",
          budgetMin: budget[0],
          budgetMax: budget[1],
          preferredCuisines: cuisines,
          dislikedCuisines: disliked,
          preferredAtmospheres: atmospheres,
          dietaryRequirements: dietary,
          noisePreference: atmospheres.includes("quiet") ? "quiet" : atmospheres.includes("lively") ? "lively" : "moderate",
          distancePreferenceKm: null,
        }),
      });
      const me = await api<{ user: User | null }>("/api/auth/me");
      if (me.user) enter(me.user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your taste.");
    }
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.eyebrow}>
        {step + 1} / {steps.length}
      </Text>
      {step === 0 ? (
        <>
          <Text style={styles.h1}>Let&apos;s get to know your taste.</Text>
          <Field label="What should we call you?" value={fullName} onChangeText={setFullName} capital="words" />
          <Text style={styles.note}>Munich is the live city. Your recommendations get sharper every time you dine.</Text>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <Text style={styles.h1}>Cuisines you crave.</Text>
          <View style={styles.chips}>
            {CUISINES.map((cuisine) => {
              const on = cuisines.includes(cuisine.id);
              return (
                <Pressable key={cuisine.id} onPress={() => toggle(cuisines, cuisine.id, setCuisines)} style={[styles.chip, on ? styles.chipActive : null]}>
                  <Text style={on ? styles.chipTextActive : styles.chipText}>
                    {cuisine.emoji} {cuisine.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.note}>Tap again in the row below to mark a cuisine you would rather skip.</Text>
          <View style={styles.chips}>
            {CUISINES.map((cuisine) => {
              const on = disliked.includes(cuisine.id);
              return (
                <Pressable key={cuisine.id} onPress={() => toggle(disliked, cuisine.id, setDisliked)} style={[styles.chip, styles.chipFill, on ? styles.chipOn : null]}>
                  <Text style={on ? styles.chipTextActive : styles.chipText}>Skip {cuisine.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <Text style={styles.h1}>The room.</Text>
          <View style={styles.chips}>
            {ATMOSPHERES.map((item) => {
              const on = atmospheres.includes(item.id);
              return (
                <Pressable key={item.id} onPress={() => toggle(atmospheres, item.id, setAtmospheres)} style={[styles.chip, on ? styles.chipActive : null]}>
                  <Text style={on ? styles.chipTextActive : styles.chipText}>
                    {item.emoji} {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.chips}>
            {DIETS.map((diet) => {
              const on = dietary.includes(diet.id);
              return (
                <Pressable key={diet.id} onPress={() => toggle(dietary, diet.id, setDietary)} style={[styles.chip, on ? styles.chipSage : null]}>
                  <Text style={on ? styles.chipInk : styles.chipText}>{diet.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <Text style={styles.h1}>A usual spend.</Text>
          <View style={styles.chips}>
            {BUDGET_TIERS.map((item) => {
              const on = tier === item.id;
              return (
                <Pressable key={item.id} onPress={() => setTier(item.id)} style={[styles.budget, on ? styles.budgetOn : null]}>
                  <Text style={[styles.h2, on ? { color: "#fff" } : null]}>{item.label}</Text>
                  <Text style={[styles.note, on ? { color: "#fff" } : null]}>{item.hint}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      {step === 4 ? (
        <>
          <Text style={styles.h1}>You&apos;re ready.</Text>
          <Text style={styles.note}>
            Your recommendations will get smarter every time you dine.
            {pendingQuery ? " Your first request is waiting on the concierge." : ""}
          </Text>
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.between}>
        <Pressable disabled={step === 0} onPress={() => setStep((value) => Math.max(0, value - 1))}>
          <Text style={[styles.note, step === 0 ? { opacity: 0.4 } : null]}>Back</Text>
        </Pressable>
        {step < 4 ? (
          <Primary compact label="Continue" onPress={() => setStep((value) => value + 1)} />
        ) : (
          <Primary compact label="Find my first table" onPress={() => void finish()} />
        )}
      </View>
    </Screen>
  );
}
