import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Pressable, Share, Text, TextInput, View } from "react-native";
import { menuLinesFromOcr, plusFeatureAccess } from "@dineai/utils";
import { ApiError, api } from "../api";
import { pickMenuPhoto, readMenuPhoto } from "../menu-scan";
import { useNav } from "../state";
import { useTheme } from "../theme";
import { Back, Field, Primary, Screen } from "../ui";

/** Pull a group invite token out of a pasted link or a dineai://g/{token} open. */
export function groupTokenFromUrl(value: string): string | null {
  const trimmed = value.trim();
  const fromPath = trimmed.match(/\/g\/([a-f0-9]{8,})/i)?.[1];
  if (fromPath) return fromPath;
  const scheme = trimmed.match(/^dineai:\/\/g\/([a-f0-9]{8,})/i)?.[1];
  if (scheme) return scheme;
  if (/^[a-f0-9]{8,}$/i.test(trimmed)) return trimmed;
  return null;
}

type Connection = { provider: "gmail" | "outlook" | "whatsapp"; accountLabel: string; status: string };

export function ChannelsScreen() {
  const { styles } = useTheme();
  const [rows, setRows] = useState<Connection[]>([]);
  const [available, setAvailable] = useState({ gmail: false, outlook: false, whatsapp: false });
  const [message, setMessage] = useState<string | null>(null);
  const load = useCallback(() => {
    api<{ connections: Connection[]; available: typeof available }>("/api/channel-connections")
      .then((result) => {
        setRows(result.connections);
        setAvailable(result.available);
      })
      .catch((reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "Could not load accounts."));
  }, []);
  useEffect(() => {
    load();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") load();
    });
    return () => subscription.remove();
  }, [load]);
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Your send accounts</Text>
      <Text style={styles.note}>Connect Gmail, Outlook, or WhatsApp Business. Each send still needs your confirmation, and nothing is sent from admin@dineai.com.</Text>
      {rows.length === 0 ? <Text style={styles.note}>No account connected.</Text> : null}
      {rows.map((row) => (
        <View key={row.provider} style={styles.card}>
          <Text style={styles.small}>
            {row.provider} · {row.accountLabel}
          </Text>
          <Pressable
            onPress={() => {
              void api(`/api/channel-connections/${row.provider}`, { method: "DELETE" })
                .then(load)
                .catch((reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "Could not disconnect."));
            }}
          >
            <Text style={styles.link}>Disconnect</Text>
          </Pressable>
        </View>
      ))}
      {(["gmail", "outlook", "whatsapp"] as const).map((provider) => (
        <Primary
          key={provider}
          label={available[provider] ? `Connect ${provider}` : `${provider} not configured`}
          onPress={() => {
            void api<{ url: string | null; message: string }>("/api/channel-connections", { method: "POST", body: JSON.stringify({ provider }) })
              .then((result) => {
                setMessage(result.url ? "Continue in the browser, then return here." : result.message);
                load();
                if (result.url) return Linking.openURL(result.url);
                return undefined;
              })
              .catch((reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "Could not connect."));
          }}
        />
      ))}
      {message ? <Text style={styles.small}>{message}</Text> : null}
    </Screen>
  );
}

type GroupSummary = { id: string; title: string; city: string; date: string | null; time: string | null };

export function GroupScreen() {
  const { styles } = useTheme();
  const nav = useNav();
  const [title, setTitle] = useState("Group dinner");
  const [city, setCity] = useState("Munich");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("20:00");
  const [partySize, setPartySize] = useState("4");
  const [occasion, setOccasion] = useState("");
  const [invite, setInvite] = useState("");
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<{ groups: GroupSummary[] }>("/api/groups")
      .then((result) => setGroups(result.groups))
      .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not load dinners."));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Group dining</Text>
      <Text style={styles.note}>Friends add dietary needs and vote on the blended list. They can join from the invite without an account.</Text>
      <Field label="Title" value={title} onChangeText={setTitle} />
      <Field label="City" value={city} onChangeText={setCity} />
      <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
      <Field label="Time" value={time} onChangeText={setTime} />
      <Field label="Party" value={partySize} onChangeText={setPartySize} keyboard="numeric" />
      <Field label="Occasion" value={occasion} onChangeText={setOccasion} placeholder="Quiet birthday, one vegetarian" />
      <Primary
        label="Create invite"
        onPress={() => {
          void api<{ group: { id: string } }>("/api/groups", {
            method: "POST",
            body: JSON.stringify({
              title,
              city,
              date: date.trim() || null,
              time: time.trim() || null,
              partySize: Number(partySize) || 2,
              occasion,
            }),
          })
            .then((result) => nav.push({ name: "groupBoard", id: result.group.id }))
            .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not create the dinner."));
        }}
      />
      <Field label="Invite link" value={invite} onChangeText={setInvite} placeholder="Paste a /g/ link or dineai://g/…" />
      <Primary
        label="Open invite"
        onPress={() => {
          const token = groupTokenFromUrl(invite);
          if (!token) {
            setError("Paste the invite link.");
            return;
          }
          setError(null);
          nav.push({ name: "groupBoard", token });
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {groups.length === 0 ? <Text style={styles.note}>No dinners yet.</Text> : null}
      {groups.map((group) => (
        <Pressable key={group.id} style={styles.card} onPress={() => nav.push({ name: "groupBoard", id: group.id })}>
          <Text style={styles.cardTitle}>{group.title}</Text>
          <Text style={styles.note}>
            {group.city} · {group.date ?? "date open"} · {group.time ?? "time open"}
          </Text>
        </Pressable>
      ))}
    </Screen>
  );
}

type Place = { restaurantId: string; name: string; matchScore: number; summary: string; votes: number; neighborhood?: string };
type Member = { id: string; displayName: string; dietary: string[]; voteRestaurantId: string | null };
type Board = {
  group: { title: string; shareUrl: string; shareToken?: string; city: string; date: string | null; time: string | null };
  myMemberId?: string | null;
  members: Member[];
  places: Place[];
  relaxedDietary: boolean;
};

export function GroupBoardScreen({ id, token }: { id?: string; token?: string }) {
  const { styles } = useTheme();
  const nav = useNav();
  const [board, setBoard] = useState<Board | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [dietary, setDietary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    const path = token ? `/api/groups/share/${token}` : id ? `/api/groups/${id}` : "";
    if (!path) {
      setError("This invite is missing.");
      setLoading(false);
      return;
    }
    api<Board>(path)
      .then((result) => {
        setBoard(result);
        setError(null);
      })
      .catch((reason: unknown) => {
        setBoard(null);
        setError(reason instanceof ApiError ? reason.message : "Could not open this dinner.");
      })
      .finally(() => setLoading(false));
  }, [id, token]);
  useEffect(() => {
    load();
  }, [load]);
  if (!board) {
    return (
      <Screen>
        <Back />
        <Text style={styles.note}>{loading ? "Loading the dinner…" : (error ?? "Could not open this dinner.")}</Text>
      </Screen>
    );
  }
  const voter = memberId || board.myMemberId;
  const voteToken = token || board.group.shareToken;
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>{board.group.title}</Text>
      <Text style={styles.note}>
        {board.group.city} · {board.group.date ?? "Date open"} · {board.group.time ?? "Time open"}
      </Text>
      <Text selectable style={styles.small}>{board.group.shareUrl}</Text>
      {board.relaxedDietary ? <Text style={styles.note}>No house covers every dietary need, so this is the closest overlap.</Text> : null}
      {board.members.map((member) => (
        <Text key={member.id} style={styles.small}>
          {member.displayName}
          {member.dietary.length ? ` · ${member.dietary.join(", ")}` : ""}
        </Text>
      ))}
      <Primary label="Share invite" onPress={() => void Share.share({ message: board.group.shareUrl })} />
      {token ? (
        <View style={styles.card}>
          <Field label="Your name" value={name} onChangeText={setName} placeholder="Noah" />
          <Field label="Dietary needs" value={dietary} onChangeText={setDietary} placeholder="vegetarian, nuts" />
          <Primary
            label="Join"
            onPress={() => {
              void api<{ memberId: string }>(`/api/groups/share/${token}`, {
                method: "POST",
                body: JSON.stringify({
                  displayName: name,
                  dietary: dietary.split(",").map((item) => item.trim()).filter(Boolean),
                }),
              })
                .then((result) => {
                  setMemberId(result.memberId);
                  setError(null);
                  load();
                })
                .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not join."));
            }}
          />
        </View>
      ) : null}
      {board.places.map((place) => (
        <View key={place.restaurantId} style={styles.card}>
          <Pressable onPress={() => nav.push({ name: "restaurant", id: place.restaurantId })}>
            <Text style={styles.cardTitle}>
              {place.votes} votes · {place.matchScore}% · {place.name}
            </Text>
            {place.neighborhood ? <Text style={styles.note}>{place.neighborhood}</Text> : null}
            <Text style={styles.small}>{place.summary}</Text>
          </Pressable>
          {voteToken && voter ? (
            <Pressable
              onPress={() => {
                void api(`/api/groups/share/${voteToken}`, {
                  method: "POST",
                  body: JSON.stringify({ memberId: voter, restaurantId: place.restaurantId }),
                })
                  .then(() => {
                    setError(null);
                    load();
                  })
                  .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not record that vote."));
              }}
            >
              <Text style={styles.link}>Vote for this</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Screen>
  );
}

export function PassportScreen() {
  const { styles } = useTheme();
  const [passport, setPassport] = useState<{
    visits: number;
    points: number;
    streakWeeks: number;
    cuisines: { label: string; count: number }[];
    neighborhoods: { name: string; count: number }[];
    wrapped: { title: string; lines: string[] };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<NonNullable<typeof passport>>("/api/passport")
      .then(setPassport)
      .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not load your passport."));
  }, []);
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Food passport</Text>
      {!passport ? <Text style={styles.note}>{error ?? "Loading your passport…"}</Text> : null}
      {passport ? (
        <View style={styles.card}>
          <Text style={styles.eyebrow}>{passport.wrapped.title}</Text>
          {passport.wrapped.lines.map((line) => (
            <Text key={line} style={styles.body}>
              {line}
            </Text>
          ))}
          <Text style={styles.note}>
            {passport.visits} visits · {passport.points} points · {passport.streakWeeks}-week streak
          </Text>
          {passport.cuisines.map((row) => (
            <Text key={row.label} style={styles.small}>
              {row.label} · {row.count}
            </Text>
          ))}
          {passport.neighborhoods.map((row) => (
            <Text key={row.name} style={styles.small}>
              {row.name} · {row.count}
            </Text>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

export function WalletScreen() {
  const { styles } = useTheme();
  const [passes, setPasses] = useState<{ id: string; restaurantName: string; referenceCode: string; payload: string; date: string; time: string; status: string }[]>([]);
  const [points, setPoints] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api<{ points: number; passes: typeof passes }>("/api/wallet")
      .then((result) => {
        setPoints(result.points);
        setPasses(result.passes);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);
  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>Wallet</Text>
      <Text style={styles.note}>{points} loyalty points. Show the reference at the desk. Scanning it does not redeem an offer by itself.</Text>
      {ready && passes.length === 0 ? <Text style={styles.note}>No passes yet. A confirmed table shows up here.</Text> : null}
      {passes.map((pass) => (
        <View key={pass.id} style={styles.card}>
          <Text style={styles.cardTitle}>{pass.restaurantName}</Text>
          <Text style={styles.note}>
            {pass.date} · {pass.time} · {pass.status}
          </Text>
          <Text selectable style={styles.h2}>{pass.referenceCode}</Text>
          <Text selectable style={styles.small}>{pass.payload}</Text>
        </View>
      ))}
    </Screen>
  );
}

export function MenuScreen({ id }: { id?: string }) {
  const { styles, activeColors } = useTheme();
  const nav = useNav();
  const [text, setText] = useState("");
  const [picks, setPicks] = useState<{ dish: string; why: string }[]>([]);
  const [skipped, setSkipped] = useState<{ dish: string; reason: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [upgrade, setUpgrade] = useState(false);

  async function advise(nextText: string, source?: "scan") {
    const result = await api<{ picks: typeof picks; skipped: typeof skipped }>("/api/menu/advise", {
      method: "POST",
      body: JSON.stringify({ restaurantId: id, text: nextText, source }),
    });
    setPicks(result.picks);
    setSkipped(result.skipped);
    setError(null);
    setUpgrade(false);
  }

  async function scan(source: "camera" | "library") {
    if (scanning) return;
    setScanning(true);
    setError(null);
    setUpgrade(false);
    try {
      const [flags, me] = await Promise.all([
        api<{ flags: { key: string; enabled: boolean }[] }>("/api/flags"),
        api<{ user: { plan: string } | null }>("/api/auth/me"),
      ]);
      const access = plusFeatureAccess(flags.flags, me.user?.plan ?? "free", "menu_scanner");
      if (!access.ok) {
        setUpgrade(access.reason === "plus");
        setError(access.reason === "plus" ? "Scanning a menu is part of DineAI Plus." : "The menu scanner is turned off. You can still paste the lines.");
        return;
      }
      const photo = await pickMenuPhoto(source);
      if (!photo) return;
      let raw = "";
      try {
        raw = await readMenuPhoto(photo.uri);
      } catch (error) {
        if (!(error instanceof Error) || error.message !== "unsupported") throw error;
      }
      const lines = menuLinesFromOcr(raw);
      if (lines.length) {
        const nextText = lines.join("\n");
        setText(nextText);
        await advise(nextText, "scan");
        return;
      }
      if (!photo.base64) {
        setError("No dishes were readable in that photo. Try a closer shot, or paste the lines.");
        return;
      }
      const result = await api<{ picks: typeof picks; skipped: typeof skipped; lines: string[] }>("/api/menu/scan", {
        method: "POST",
        body: JSON.stringify({ restaurantId: id, image: photo.base64 }),
      });
      setText(result.lines.join("\n"));
      setPicks(result.picks);
      setSkipped(result.skipped);
      setError(result.lines.length ? null : "No dishes were readable in that photo. Try a closer shot, or paste the lines.");
      setUpgrade(false);
    } catch (reason: unknown) {
      const code = reason instanceof Error ? reason.message : "";
      if (code === "camera-denied") setError("Camera access is off. You can paste the menu or choose a photo.");
      else if (code === "unsupported") setError("This install cannot read a photo yet. Paste the menu. A development build includes the scanner.");
      else {
        setError(reason instanceof ApiError ? reason.message : "Could not read that photo. Paste the lines.");
        if (reason instanceof ApiError && reason.message.toLowerCase().includes("plus")) setUpgrade(true);
      }
    } finally {
      setScanning(false);
    }
  }

  return (
    <Screen>
      <Back />
      <Text style={styles.h1}>What should I order?</Text>
      <Text style={styles.note}>Paste the menu, scan a photo, or leave it blank to use the house highlights. Dishes that conflict with your dietary notes are skipped. Nothing is invented.</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        placeholder="One dish per line"
        placeholderTextColor={activeColors.muted}
        style={[styles.input, { minHeight: 120, textAlignVertical: "top" }]}
      />
      <Primary
        label={scanning ? "Reading the photo…" : "Read the menu"}
        disabled={scanning}
        onPress={() => {
          void advise(text).catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not read that menu."));
        }}
      />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable onPress={() => void scan("camera")} style={styles.ghost}>
          <Text style={styles.ghostText}>Scan with camera</Text>
        </Pressable>
        <Pressable onPress={() => void scan("library")} style={styles.ghost}>
          <Text style={styles.ghostText}>Choose a photo</Text>
        </Pressable>
      </View>
      <Text style={styles.note}>The photo is read on this phone when it can. Otherwise it is sent once, read, and not stored. Dishes that are not in the picture are not added.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {upgrade ? (
        <Pressable onPress={() => nav.push({ name: "billing" })}>
          <Text style={styles.link}>See DineAI Plus</Text>
        </Pressable>
      ) : null}
      {picks.map((pick) => (
        <Text key={pick.dish} style={styles.small}>
          {pick.dish} — {pick.why}
        </Text>
      ))}
      {skipped.map((row) => (
        <Text key={row.dish} style={styles.note}>
          Skip {row.dish}. {row.reason}
        </Text>
      ))}
    </Screen>
  );
}
