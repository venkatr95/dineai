"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";

export function UpdateBooking({ id, currentTime }: { id: string, currentTime: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [newTime, setNewTime] = useState(currentTime);
  const [loading, setLoading] = useState(false);

  if (!isEditing) {
    return (
      <button
        className="mt-6 text-sm text-plum font-semibold block mb-4"
        type="button"
        onClick={() => setIsEditing(true)}
      >
        Update booking time
      </button>
    );
  }

  return (
    <div className="mt-6 mb-4 rounded-xl border border-line p-4">
      <h3 className="font-semibold text-plum mb-3">Adjust Reservation Time</h3>
      <div className="flex gap-2 mb-3">
        <input 
          type="time" 
          value={newTime}
          onChange={(e) => setNewTime(e.target.value)}
          className="rounded-lg border border-line px-3 py-2 text-sm"
          required
        />
        <button
          className="rounded-lg bg-plum px-4 py-2 text-sm text-white"
          disabled={loading || newTime === currentTime}
          onClick={async () => {
            setLoading(true);
            setError(null);
            try {
              await api(`/api/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ time: newTime }) });
              setIsEditing(false);
              router.refresh();
            } catch (reason) {
              setError(reason instanceof ApiError ? reason.message : "Could not update time.");
            } finally {
              setLoading(false);
            }
          }}
        >
          {loading ? "Updating..." : "Save Time"}
        </button>
        <button
          className="rounded-lg border border-line px-4 py-2 text-sm text-muted"
          onClick={() => {
            setIsEditing(false);
            setNewTime(currentTime);
          }}
        >
          Cancel
        </button>
      </div>
      {error && <p className="text-sm text-coral">{error}</p>}
    </div>
  );
}
