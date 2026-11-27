"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";

export function CancelBooking({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-6">
      <button
        className="text-sm text-coral"
        type="button"
        onClick={async () => {
          try {
            await api(`/api/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) });
            router.refresh();
          } catch (reason) {
            setError(reason instanceof ApiError ? reason.message : "Could not cancel.");
          }
        }}
      >
        Cancel reservation
      </button>
      {error ? <p className="mt-2 text-sm text-coral">{error}</p> : null}
      <p className="mt-2 text-xs text-muted">You can cancel until two hours before the table.</p>
    </div>
  );
}
