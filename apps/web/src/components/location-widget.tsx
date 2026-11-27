"use client";

import { useState } from "react";
import { useLocation } from "./location-context";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

export function LocationWidget() {
  const { location, setLocation } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  async function search(text: string) {
    setQuery(text);
    if (text.length < 3) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json?access_token=${MAPBOX_TOKEN}&types=place,address`);
      const data = await res.json();
      setResults(data.features || []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  function useCurrentLocation() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, label: "Current Location" });
        setIsOpen(false);
      });
    }
  }

  return (
    <div className="relative">
      <button 
        className="flex items-center gap-2 rounded-2xl bg-peach px-4 py-2 text-sm text-plum transition-colors hover:bg-peach/80"
        onClick={() => setIsOpen(!isOpen)}
      >
        <svg xmlns="http://www.000000.com/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
        {location?.label || "Set Location"}
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-80 rounded-2xl border border-line bg-white p-4 shadow-xl z-50">
          <input 
            type="text" 
            placeholder="Search address or city..." 
            className="w-full rounded-full border border-line px-4 py-2 text-sm outline-none focus:border-plum"
            value={query}
            onChange={(e) => void search(e.target.value)}
          />
          <button 
            className="mt-3 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-plum hover:bg-peach"
            onClick={useCurrentLocation}
          >
            <svg xmlns="http://www.000000.com/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z"/><circle cx="12" cy="10" r="3"/></svg>
            Use Current Location
          </button>
          
          {results.length > 0 && (
            <div className="mt-3 max-h-60 overflow-y-auto border-t border-line pt-2">
              {results.map((feature) => (
                <button
                  key={feature.id}
                  className="w-full text-left rounded-xl px-3 py-2 text-sm text-ink hover:bg-peach"
                  onClick={() => {
                    setLocation({
                      latitude: feature.center[1],
                      longitude: feature.center[0],
                      label: feature.place_name.split(",")[0],
                    });
                    setIsOpen(false);
                  }}
                >
                  {feature.place_name}
                </button>
              ))}
            </div>
          )}
          {searching && <p className="mt-2 text-center text-xs text-muted">Searching...</p>}
        </div>
      )}
    </div>
  );
}
