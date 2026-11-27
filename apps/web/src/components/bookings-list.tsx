"use client";

import { useState } from "react";
import Link from "next/link";
import { formatLongDate } from "@dineai/utils";

type Booking = any;

export function BookingsList({ grouped, archived }: { grouped: Record<string, Record<string, Record<string, Booking[]>>>, archived: Booking[] }) {
  const [expandedYears, setExpandedYears] = useState<Record<string, boolean>>({});
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const toggleYear = (y: string) => setExpandedYears(prev => ({ ...prev, [y]: !prev[y] }));

  // Flatten active bookings to apply pagination if needed, or keep grouped? 
  // The prompt says "Add expander/collapsible in lists if there are many entries. Also use pagination to show 10 entries per page. But also make this paggination number customizable per page."
  // Pagination on a grouped list is tricky. We'll flatten the list for pagination.
  const flatActive: Booking[] = [];
  Object.keys(grouped).sort((a,b) => Number(b) - Number(a)).forEach(y => {
    Object.keys(grouped[y] ?? {}).sort((a,b) => Number(b) - Number(a)).forEach(m => {
      Object.keys((grouped[y] ?? {})[m] ?? {}).sort((a,b) => Number(b) - Number(a)).forEach(d => {
        flatActive.push(...(((grouped[y] ?? {})[m] ?? {})[d] ?? []));
      });
    });
  });

  const totalPages = Math.ceil(flatActive.length / pageSize);
  const currentBookings = flatActive.slice((page - 1) * pageSize, page * pageSize);

  const renderBooking = (booking: Booking) => (
    <li key={booking.id} className="mt-2">
      <Link href={`/app/bookings/${booking.id}`} className="block rounded-3xl bg-white p-4 shadow-sm hover:shadow-md">
        <span className="serif text-2xl text-plum">{booking.restaurantName}</span>
        <span className="mt-1 block text-sm text-muted">
          {formatLongDate(booking.date)} · {booking.time} · Party of {booking.partySize} · {booking.status}
        </span>
      </Link>
    </li>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl text-plum font-bold">Active Bookings</h2>
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted">Per page:</label>
          <select 
            value={pageSize} 
            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            className="border border-line rounded px-2 py-1 text-sm bg-white"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {flatActive.length === 0 ? (
        <p className="text-muted">No active bookings found.</p>
      ) : (
        <>
          <ul className="mb-4">
            {currentBookings.map(renderBooking)}
          </ul>
          
          <div className="flex items-center justify-between mt-4 mb-8">
            <button 
              disabled={page === 1} 
              onClick={() => setPage(p => p - 1)}
              className="px-4 py-2 rounded-xl bg-peach text-plum disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-muted">Page {page} of {totalPages || 1}</span>
            <button 
              disabled={page === totalPages} 
              onClick={() => setPage(p => p + 1)}
              className="px-4 py-2 rounded-xl bg-peach text-plum disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </>
      )}

      {/* Grouped View (Collapsible Archive) */}
      {archived.length > 0 && (
        <div className="mt-12 pt-8 border-t border-line">
          <h2 className="text-3xl text-plum font-bold mb-4">Archived (&gt; 2 Years)</h2>
          <details className="group">
            <summary className="cursor-pointer text-plum font-semibold mb-4 hover:underline">
              View Archived Bookings ({archived.length})
            </summary>
            <ul className="mt-4">{archived.map(renderBooking)}</ul>
          </details>
        </div>
      )}
    </div>
  );
}
