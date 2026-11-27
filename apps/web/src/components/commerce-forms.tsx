"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";

function note(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export function RedeemForm() {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    setMessage(null);
    try {
      const result = await api<{ redemption: { id: string; status: string } }>("/api/partner/redemptions", {
        method: "POST",
        body: JSON.stringify({ referenceCode: code.trim(), idempotencyKey: `desk-${code.trim()}-${Date.now()}` }),
      });
      setMessage(result.redemption.status === "succeeded" ? "Redeemed. One use is now recorded." : "Not redeemed.");
      setCode("");
    } catch (error) {
      setMessage(note(error, "Could not redeem."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="mt-4 space-y-3 rounded-[28px] bg-white p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="block text-sm">
        Booking reference
        <input value={code} onChange={(event) => setCode(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" placeholder="DN-ABC123" />
      </label>
      <button type="submit" disabled={pending || code.trim().length < 4} className="rounded-full bg-plum px-4 py-2 text-sm text-white disabled:opacity-50">
        {pending ? "Checking…" : "Validate and redeem"}
      </button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
      <p className="text-xs text-muted">A second attempt on the same booking is rejected. Opening this screen is not a redemption.</p>
    </form>
  );
}

export function CollectionForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    try {
      await api("/api/collections", { method: "POST", body: JSON.stringify({ title, visibility: "private", restaurantIds: [] }) });
      setTitle("");
      setMessage("Collection saved.");
      router.refresh();
    } catch (error) {
      setMessage(note(error, "Could not save the collection."));
    }
  }

  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="text-sm">
        New collection
        <input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 block rounded-2xl border border-line px-3 py-2" />
      </label>
      <button type="submit" className="rounded-full bg-plum px-4 py-2 text-sm text-white">Save</button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </form>
  );
}

export function GiftForm() {
  const router = useRouter();
  const [months, setMonths] = useState(1);
  const [code, setCode] = useState("");
  const [redeem, setRedeem] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="mt-6 space-y-4">
      <form
        className="rounded-[28px] bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void api<{ gift: { code: string; status: string } }>("/api/gifts", { method: "POST", body: JSON.stringify({ months }) })
            .then((result) => {
              setCode(result.gift.code);
              setMessage(result.gift.status === "available" ? "Gift code is ready in this demo." : "The code stays locked until payment is confirmed.");
              router.refresh();
            })
            .catch((error: unknown) => setMessage(note(error, "Could not create a gift.")));
        }}
      >
        <p className="serif text-2xl text-plum">Give Plus</p>
        <label className="mt-3 block text-sm">
          Months
          <select value={months} onChange={(event) => setMonths(Number(event.target.value))} className="mt-1 block rounded-2xl border border-line px-3 py-2">
            <option value={1}>1</option>
            <option value={3}>3</option>
            <option value={12}>12</option>
          </select>
        </label>
        <button type="submit" className="mt-3 rounded-full bg-coral px-4 py-2 text-sm text-white">Create gift</button>
        {code ? <p className="mt-2 text-sm">Code {code}</p> : null}
      </form>
      <form
        className="rounded-[28px] bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void api("/api/gifts/redeem", { method: "POST", body: JSON.stringify({ code: redeem }) })
            .then(() => {
              setMessage("Plus is active on this account.");
              router.refresh();
            })
            .catch((error: unknown) => setMessage(note(error, "Could not redeem that code.")));
        }}
      >
        <label className="block text-sm">
          Redeem a code
          <input value={redeem} onChange={(event) => setRedeem(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
        </label>
        <button type="submit" className="mt-3 rounded-full bg-plum px-4 py-2 text-sm text-white">Redeem</button>
      </form>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </div>
  );
}

export function DisputeForm() {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void api("/api/disputes", { method: "POST", body: JSON.stringify({ kind: "booking", reason }) })
          .then(() => {
            setReason("");
            setMessage("Opened. Support can see the original record.");
            router.refresh();
          })
          .catch((error: unknown) => setMessage(note(error, "Could not open a dispute.")));
      }}
    >
      <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={4} className="w-full rounded-2xl border border-line px-3 py-2" placeholder="What went wrong?" />
      <button type="submit" className="rounded-full bg-plum px-4 py-2 text-sm text-white">Open dispute</button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </form>
  );
}

export function ResolveDisputeButton({ id }: { id: string }) {
  const router = useRouter();
  const [resolution, setResolution] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void api(`/api/admin/disputes/${id}/resolve`, { method: "POST", body: JSON.stringify({ status: "resolved", resolution }) })
          .then(() => router.refresh())
          .catch((error: unknown) => setMessage(note(error, "Could not resolve.")));
      }}
    >
      <input value={resolution} onChange={(event) => setResolution(event.target.value)} className="w-full rounded-2xl border border-line px-3 py-2 text-sm" placeholder="Resolution" />
      <button type="submit" className="rounded-full bg-plum px-3 py-1 text-sm text-white">Resolve</button>
      {message ? <p className="text-xs text-coral">{message}</p> : null}
    </form>
  );
}

export function SuspendDealButton({ id }: { id: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  return (
    <form
      className="mt-2 flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void api("/api/admin/deals/status", { method: "POST", body: JSON.stringify({ dealId: id, status: "suspended", reason }) }).then(() => router.refresh());
      }}
    >
      <input value={reason} onChange={(event) => setReason(event.target.value)} className="rounded-2xl border border-line px-3 py-1 text-sm" placeholder="Why suspend" />
      <button type="submit" className="rounded-full bg-coral px-3 py-1 text-sm text-white">Suspend</button>
    </form>
  );
}

export function StaffInvite({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"staff" | "manager">("staff");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void api("/api/partner/staff", { method: "POST", body: JSON.stringify({ restaurantId, email, role }) })
          .then(() => {
            setMessage("Staff access saved.");
            setEmail("");
            router.refresh();
          })
          .catch((error: unknown) => setMessage(note(error, "Could not add staff.")));
      }}
    >
      <input value={email} onChange={(event) => setEmail(event.target.value)} className="rounded-2xl border border-line px-3 py-2 text-sm" placeholder="Email" />
      <select value={role} onChange={(event) => setRole(event.target.value === "manager" ? "manager" : "staff")} className="rounded-2xl border border-line px-3 py-2 text-sm">
        <option value="staff">Staff</option>
        <option value="manager">Manager</option>
      </select>
      <button type="submit" className="rounded-full bg-plum px-3 py-2 text-sm text-white">Add</button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </form>
  );
}

export function DealEditor({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="mt-3 space-y-2 rounded-[28px] bg-white p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void api("/api/partner/deals", {
          method: "POST",
          body: JSON.stringify({
            restaurantId,
            title,
            summary: title,
            dealType: "percent_off",
            valueAmount: 15,
            partySizeMin: 1,
            partySizeMax: 2,
            memberRequired: true,
            weekdays: ["tue", "wed", "thu"],
            timeStart: "18:00",
            timeEnd: "22:00",
            bookingRequired: true,
            status: "draft",
            terms: "Plus members. Tuesday to Thursday, 18:00–22:00, parties of 1–2. 15% off food. One redemption per confirmed booking. Show the booking reference to staff.",
          }),
        })
          .then(() => {
            setTitle("");
            setMessage("Draft saved. Publish it when the terms are final.");
            router.refresh();
          })
          .catch((error: unknown) => setMessage(note(error, "Could not save the offer.")));
      }}
    >
      <p className="text-sm">New draft, 15% off, Tuesday–Thursday, parties of 1–2. Terms are fixed in this form so an incomplete rule cannot be published by accident.</p>
      <input value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-2xl border border-line px-3 py-2 text-sm" placeholder="Offer title" />
      <button type="submit" className="rounded-full bg-plum px-4 py-2 text-sm text-white">Save draft</button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </form>
  );
}

export function PublishDealButton({ id }: { id: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <button
      type="button"
      className="text-sm underline"
      onClick={() => {
        void api(`/api/partner/deals/${id}/status`, { method: "POST", body: JSON.stringify({ status: "active", reason: "Published from the restaurant desk." }) })
          .then(() => router.refresh())
          .catch((error: unknown) => setMessage(note(error, "Could not publish.")));
      }}
    >
      Publish
      {message ? <span className="ml-2 text-coral">{message}</span> : null}
    </button>
  );
}
