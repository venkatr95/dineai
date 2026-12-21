"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { menuLinesFromOcr, plusFeatureAccess } from "@dineai/utils";
import { ApiError, api } from "@/lib/api";
import { detectMenuImage, menuPhotoPayload } from "@/lib/menu-image";

type Connection = { provider: "gmail" | "outlook" | "whatsapp"; accountLabel: string; status: string };

export function ChannelPanel() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [available, setAvailable] = useState({ gmail: false, outlook: false, whatsapp: false });
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<{ connections: Connection[]; available: typeof available }>("/api/channel-connections")
      .then((result) => {
        setConnections(result.connections);
        setAvailable(result.available);
      })
      .catch((reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "Could not load connected accounts."));
  }

  useEffect(() => {
    load();
  }, []);

  async function connect(provider: Connection["provider"]) {
    setMessage(null);
    try {
      const result = await api<{ available: boolean; url: string | null; message: string }>("/api/channel-connections", {
        method: "POST",
        body: JSON.stringify({ provider }),
      });
      if (result.url) {
        window.location.href = result.url;
        return;
      }
      setMessage(result.message);
      load();
    } catch (reason) {
      setMessage(reason instanceof ApiError ? reason.message : "Could not connect that account.");
    }
  }

  return (
    <section className="mt-8 rounded-[28px] bg-white p-5 shadow-card">
      <h2 className="serif text-3xl text-plum">Send from your account</h2>
      <p className="mt-2 text-sm text-muted">
        Gmail and Outlook send from the address you connect. WhatsApp uses an authorized Business number. Every send still asks you first. Nothing goes out from admin@dineai.com. If a provider is not configured, the composer handoff stays available.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {connections.length === 0 ? <li className="text-muted">No account connected.</li> : null}
        {connections.map((row) => (
          <li key={row.provider} className="flex items-center justify-between gap-3">
            <span>
              {row.provider} · {row.accountLabel}
            </span>
            <button
              className="text-coral"
              type="button"
              onClick={() => {
                void api(`/api/channel-connections/${row.provider}`, { method: "DELETE" }).then(load);
              }}
            >
              Disconnect
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {(["gmail", "outlook", "whatsapp"] as const).map((provider) => (
          <button key={provider} className="rounded-full border border-line px-3 py-2 text-sm" type="button" onClick={() => void connect(provider)}>
            {available[provider] ? `Connect ${provider}` : `${provider} not configured`}
          </button>
        ))}
      </div>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
    </section>
  );
}

export function NextBookingCard() {
  const [booking, setBooking] = useState<{ id: string; restaurantName: string; date: string; time: string; referenceCode: string; secondsLeft: number } | null>(null);
  useEffect(() => {
    api<{ booking: typeof booking }>("/api/widget/next")
      .then((result) => setBooking(result.booking))
      .catch(() => undefined);
  }, []);
  if (!booking) return null;
  const hours = Math.floor(booking.secondsLeft / 3600);
  return (
    <Link href={`/app/bookings/${booking.id}`} className="mt-4 block rounded-3xl bg-plum px-4 py-3 text-white">
      <p className="text-xs uppercase tracking-wide">Next table</p>
      <p className="serif text-2xl">{booking.restaurantName}</p>
      <p className="text-sm">
        {booking.date} · {booking.time} · {booking.referenceCode} · {hours}h left
      </p>
    </Link>
  );
}

export function VisitPrompt() {
  const [prompt, setPrompt] = useState<{ bookingId: string; restaurantName: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    const locate = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition((position) => {
        void api<{ prompt: typeof prompt }>(`/api/visits/nearby?lat=${position.coords.latitude}&lng=${position.coords.longitude}`)
          .then((result) => setPrompt(result.prompt))
          .catch(() => undefined);
      });
    };
    locate();
  }, []);
  if (!prompt) return null;
  async function answer(keep: boolean) {
    if (!prompt) return;
    const result = await api<{ points: number }>("/api/visits/answer", { method: "POST", body: JSON.stringify({ bookingId: prompt.bookingId, keep }) });
    setNote(keep ? `Saved to your taste. +${result.points} points.` : "Skipped. Your taste profile was updated.");
    setPrompt(null);
  }
  return (
    <div className="mt-4 rounded-3xl bg-peach p-4">
      <p className="font-medium text-plum">Remember {prompt.restaurantName}?</p>
      <p className="text-sm text-muted">You are near a place you already visited. This updates your taste profile.</p>
      <div className="mt-3 flex gap-2">
        <button className="rounded-full bg-plum px-3 py-2 text-sm text-white" type="button" onClick={() => void answer(true)}>
          Yes
        </button>
        <button className="rounded-full border border-line px-3 py-2 text-sm" type="button" onClick={() => void answer(false)}>
          Not for me
        </button>
      </div>
      {note ? <p className="mt-2 text-sm">{note}</p> : null}
    </div>
  );
}

type Place = { restaurantId: string; name: string; matchScore: number; summary: string; votes: number; neighborhood: string };
type Board = {
  group: { id: string; title: string; city: string; date: string | null; time: string | null; shareUrl: string; shareToken?: string; status: string };
  myMemberId?: string | null;
  members: { id: string; displayName: string; dietary: string[]; voteRestaurantId: string | null }[];
  places: Place[];
  relaxedDietary: boolean;
};

export function GroupDesk() {
  const [groups, setGroups] = useState<Board["group"][]>([]);
  const [error, setError] = useState<string | null>(null);
  function load() {
    api<{ groups: Board["group"][] }>("/api/groups")
      .then((result) => setGroups(result.groups))
      .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not load dinners."));
  }
  useEffect(() => {
    load();
  }, []);
  return (
    <div>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void api<Board>("/api/groups", {
            method: "POST",
            body: JSON.stringify({
              title: form.get("title"),
              city: form.get("city"),
              date: form.get("date"),
              time: form.get("time"),
              partySize: Number(form.get("partySize")),
              occasion: form.get("occasion"),
            }),
          })
            .then(() => {
              setError(null);
              load();
            })
            .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not create the dinner."));
        }}
      >
        <label className="block text-sm">
          Title
          <input name="title" required placeholder="Maya's birthday" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <label className="block text-sm">
          City
          <input name="city" defaultValue="Munich" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            Date
            <input name="date" type="date" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="block text-sm">
            Time
            <input name="time" type="time" defaultValue="20:00" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
        </div>
        <label className="block text-sm">
          Party
          <input name="partySize" type="number" min={1} max={20} defaultValue={4} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <label className="block text-sm">
          Occasion
          <input name="occasion" placeholder="Quiet birthday, one vegetarian" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <button className="rounded-full bg-coral px-4 py-2 text-sm text-white" type="submit">
          Create the invite
        </button>
      </form>
      {error ? <p className="mt-3 text-sm text-coral">{error}</p> : null}
      <ul className="mt-6 space-y-3">
        {groups.map((group) => (
          <li key={group.id} className="rounded-3xl bg-white p-4">
            <Link className="serif text-2xl text-plum" href={`/app/groups/${group.id}`}>
              {group.title}
            </Link>
            <p className="text-sm text-muted">
              {group.city} · {group.date ?? "date open"} · {group.time ?? "time open"}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GroupBoard({ id, token }: { id?: string; token?: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [dietary, setDietary] = useState("");

  function load() {
    const path = token ? `/api/groups/share/${token}` : `/api/groups/${id}`;
    api<Board>(path)
      .then(setBoard)
      .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not open this dinner."));
  }
  useEffect(() => {
    load();
  }, [id, token]);

  if (!board) return <p className="text-sm text-muted">{error ?? "Loading the dinner…"}</p>;
  return (
    <div>
      <h1 className="serif text-5xl text-plum">{board.group.title}</h1>
      <p className="mt-2 text-muted">
        {board.group.city} · {board.group.date ?? "Date open"} · {board.group.time ?? "Time open"}
      </p>
      <p className="mt-2 text-sm">Share this link. Friends add what they eat, then vote.</p>
      <p className="mt-1 break-all text-sm text-plum">{board.group.shareUrl}</p>
      {board.relaxedDietary ? <p className="mt-3 text-sm">No house covers every dietary need, so the list shows the closest overlap.</p> : null}
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        {board.members.map((member) => (
          <li key={member.id} className="rounded-full bg-peach px-3 py-1">
            {member.displayName}
            {member.dietary.length ? ` · ${member.dietary.join(", ")}` : ""}
          </li>
        ))}
      </ul>
      {token ? (
        <form
          className="mt-4 flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void api<{ memberId: string }>(`/api/groups/share/${token}`, {
              method: "POST",
              body: JSON.stringify({ displayName: name, dietary: dietary.split(",").map((item) => item.trim()).filter(Boolean) }),
            })
              .then((result) => {
                setMemberId(result.memberId);
                load();
              })
              .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not join."));
          }}
        >
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" className="rounded-2xl border border-line px-3 py-2" />
          <input value={dietary} onChange={(event) => setDietary(event.target.value)} placeholder="vegetarian, nuts" className="rounded-2xl border border-line px-3 py-2" />
          <button className="rounded-full bg-plum px-4 py-2 text-sm text-white" type="submit">
            Join
          </button>
        </form>
      ) : null}
      <ol className="mt-6 space-y-3">
        {board.places.map((place) => (
          <li key={place.restaurantId} className="rounded-3xl bg-white p-4">
            <p className="serif text-2xl text-plum">
              {place.votes} votes · {place.matchScore}% · {place.name}
            </p>
            <p className="text-sm text-muted">{place.neighborhood}</p>
            <p className="mt-1 text-sm">{place.summary}</p>
            {(token || board.group.shareToken) && (memberId || board.myMemberId) ? (
              <button
                className="mt-2 text-sm text-plum underline"
                type="button"
                onClick={() => {
                  const voteToken = token || board.group.shareToken;
                  const voter = memberId || board.myMemberId;
                  void api(`/api/groups/share/${voteToken}`, {
                    method: "POST",
                    body: JSON.stringify({ memberId: voter, restaurantId: place.restaurantId }),
                  }).then(load);
                }}
              >
                Vote for this
              </button>
            ) : null}
            <Link className="mt-2 block text-sm" href={`/app/restaurants/${place.restaurantId}`}>
              Open the house
            </Link>
          </li>
        ))}
      </ol>
      {error ? <p className="mt-3 text-sm text-coral">{error}</p> : null}
    </div>
  );
}

export function PassportCard() {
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
  if (!passport) return <p className="text-sm text-muted">{error ?? "Loading your passport…"}</p>;
  return (
    <div className="rounded-[28px] bg-white p-5 shadow-card">
      <p className="text-sm uppercase tracking-wide text-coral">{passport.wrapped.title}</p>
      <ul className="mt-3 space-y-1">
        {passport.wrapped.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        {passport.visits} visits · {passport.points} points · {passport.streakWeeks}-week streak
      </p>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        {passport.cuisines.map((row) => (
          <span key={row.label} className="rounded-full bg-peach px-3 py-1">
            {row.label} · {row.count}
          </span>
        ))}
        {passport.neighborhoods.map((row) => (
          <span key={row.name} className="rounded-full border border-line px-3 py-1">
            {row.name} · {row.count}
          </span>
        ))}
      </div>
    </div>
  );
}

export function WalletCard() {
  const [wallet, setWallet] = useState<{ points: number; passes: { id: string; restaurantName: string; date: string; time: string; referenceCode: string; payload: string; status: string }[] } | null>(null);
  useEffect(() => {
    api<NonNullable<typeof wallet>>("/api/wallet")
      .then(setWallet)
      .catch(() => setWallet({ points: 0, passes: [] }));
  }, []);
  if (!wallet) return <p className="text-sm text-muted">Loading your passes…</p>;
  return (
    <div>
      <p className="text-sm text-muted">{wallet.points} loyalty points. Show the reference at the desk. Scanning it does not redeem an offer by itself.</p>
      <ul className="mt-4 space-y-3">
        {wallet.passes.length === 0 ? <li>No passes yet.</li> : null}
        {wallet.passes.map((pass) => (
          <li key={pass.id} className="rounded-3xl bg-white p-4">
            <p className="serif text-2xl text-plum">{pass.restaurantName}</p>
            <p className="text-sm text-muted">
              {pass.date} · {pass.time} · {pass.status}
            </p>
            <p className="mt-3 font-mono text-2xl tracking-widest">{pass.referenceCode}</p>
            <p className="text-xs text-muted">{pass.payload}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MenuAdvisor({ restaurantId }: { restaurantId?: string }) {
  const [text, setText] = useState("");
  const [picks, setPicks] = useState<{ dish: string; why: string }[]>([]);
  const [skipped, setSkipped] = useState<{ dish: string; reason: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function advise(nextText: string, source?: "scan") {
    const result = await api<{ picks: typeof picks; skipped: typeof skipped }>("/api/menu/advise", {
      method: "POST",
      body: JSON.stringify({ restaurantId, text: nextText, source }),
    });
    setPicks(result.picks);
    setSkipped(result.skipped);
    setError(null);
    setUpgrade(false);
  }

  async function scan(file: File) {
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
      const local = menuLinesFromOcr(await detectMenuImage(file));
      if (local.length) {
        const nextText = local.join("\n");
        setText(nextText);
        await advise(nextText, "scan");
        return;
      }
      const result = await api<{ picks: typeof picks; skipped: typeof skipped; lines: string[] }>("/api/menu/scan", {
        method: "POST",
        body: JSON.stringify({ restaurantId, image: await menuPhotoPayload(file) }),
      });
      setText(result.lines.join("\n"));
      setPicks(result.picks);
      setSkipped(result.skipped);
      setError(result.lines.length ? null : "No dishes were readable in that photo. Try a closer shot, or paste the lines.");
      setUpgrade(false);
    } catch (reason: unknown) {
      setError(reason instanceof ApiError ? reason.message : "Could not read that photo. Paste the lines.");
      if (reason instanceof ApiError && reason.message.toLowerCase().includes("plus")) setUpgrade(true);
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="mt-4">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={4}
        placeholder="Paste menu lines, one dish per line"
        className="w-full rounded-2xl border border-line px-3 py-2 text-sm"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className="rounded-full bg-plum px-4 py-2 text-sm text-white disabled:opacity-60"
          type="button"
          disabled={scanning}
          onClick={() => {
            void advise(text).catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not read that menu."));
          }}
        >
          What should I order?
        </button>
        <button
          className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-60"
          type="button"
          disabled={scanning}
          onClick={() => fileRef.current?.click()}
        >
          {scanning ? "Reading the photo…" : "Scan a menu photo"}
        </button>
        <input
          ref={fileRef}
          className="sr-only"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void scan(file);
          }}
        />
      </div>
      <p className="mt-2 text-sm text-muted">The photo is read here when the browser can. Otherwise it is sent once, read, and not stored. Dishes that are not in the picture are not added.</p>
      {error ? <p className="mt-2 text-sm text-coral">{error}</p> : null}
      {upgrade ? (
        <p className="mt-2 text-sm">
          <Link href="/app/settings/billing" className="underline">See DineAI Plus</Link>
        </p>
      ) : null}
      <ul className="mt-3 space-y-2 text-sm">
        {picks.map((pick) => (
          <li key={pick.dish}>
            <span className="font-medium">{pick.dish}</span> — {pick.why}
          </li>
        ))}
        {skipped.map((row) => (
          <li key={row.dish} className="text-muted">
            Skip {row.dish}. {row.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}
