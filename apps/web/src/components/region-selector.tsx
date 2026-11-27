"use client";

import { useState, useMemo } from "react";
import { MapPicker } from "./map-picker";
import { Country, City } from "country-state-city";
import ISO6391 from "iso-639-1";
import { useTranslation } from "react-i18next";

const LANGUAGES = ISO6391.getAllCodes().map(code => ({
  id: code,
  name: ISO6391.getName(code),
  local: ISO6391.getNativeName(code) || ISO6391.getName(code)
}));

const getSymbol = (currencyCode: string) => {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: currencyCode }).formatToParts(0).find(p => p.type === 'currency')?.value || "";
  } catch (e) {
    return "";
  }
};

export function RegionSelector() {
  const { i18n } = useTranslation();
  const regions = useMemo(() => Country.getAllCountries().map(c => {
    const code = c.currency || "USD";
    return {
      id: c.isoCode,
      name: c.name,
      currency: `${code} ${getSymbol(code)}`.trim(),
      flag: c.flag
    };
  }), []);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"LANGUAGE" | "REGION">("LANGUAGE");
  const [lang, setLang] = useState("en");
  const [region, setRegion] = useState("DE");
  const [city, setCity] = useState("Munich");
  const [address, setAddress] = useState("");
  const [search, setSearch] = useState("");

  const filteredRegions = regions.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()));
  const activeFlag = regions.find((r) => r.id === region)?.flag ?? "🌐";
  const activeCities = useMemo(() => City.getCitiesOfCountry(region) || [], [region]);

  return (
    <div className="relative inline-block text-left">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-md bg-transparent p-2 hover:bg-black/5 dark:hover:bg-white/5"
      >
        <span className="text-xl leading-none">{activeFlag}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-ink"
        >
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-50 mt-2 flex w-80 flex-col rounded-lg bg-white p-4 shadow-xl ring-1 ring-black/5 dark:ring-white/10 sm:w-[360px]">
            <button onClick={() => setOpen(false)} className="absolute right-4 top-4 text-muted hover:text-ink">
              ✕
            </button>
            <div className="flex gap-4 border-b border-line">
              <button
                className={`pb-2 text-sm font-medium transition-colors ${tab === "LANGUAGE" ? "border-b-2 border-ink text-ink" : "text-muted hover:text-ink"}`}
                onClick={() => setTab("LANGUAGE")}
              >
                LANGUAGE
              </button>
              <button
                className={`pb-2 text-sm font-medium transition-colors ${tab === "REGION" ? "border-b-2 border-ink text-ink" : "text-muted hover:text-ink"}`}
                onClick={() => setTab("REGION")}
              >
                REGION & ADDRESS
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] overflow-y-auto">
              {tab === "LANGUAGE" && (
                <div>
                  <p className="mb-4 text-sm text-ink">Choose the language you'd like to browse the site in</p>
                  <ul className="flex flex-col">
                    {LANGUAGES.map((l) => (
                      <li key={l.id}>
                        <button
                          onClick={() => { setLang(l.id); i18n.changeLanguage(l.id); }}
                          className="flex w-full items-center justify-between border-b border-line py-3 text-left hover:bg-black/5 dark:hover:bg-white/5 px-2 -mx-2 rounded-md"
                        >
                          <div>
                            <p className="text-sm text-ink">{l.local}</p>
                            <p className="text-xs text-muted">{l.name}</p>
                          </div>
                          {i18n.language === l.id && <span className="text-ink">✓</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {tab === "REGION" && (
                <div className="flex flex-col gap-4">
                  <p className="text-sm text-ink">
                    Choose a country or region. This affects availability of items and delivery options.
                  </p>
                  
                  <div className="relative">
                    <svg className="absolute left-3 top-2.5 h-4 w-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      type="text"
                      placeholder="Search regions..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full rounded-md border-b border-line bg-transparent pb-2 pl-9 pt-2 text-sm text-ink outline-none"
                    />
                  </div>

                  <ul className="flex flex-col">
                    {filteredRegions.map((r) => (
                      <li key={r.id}>
                        <button
                          onClick={() => { 
                            setRegion(r.id); 
                            const newCities = City.getCitiesOfCountry(r.id) || [];
                            setCity(newCities.length > 0 ? newCities[0]?.name || "" : ""); 
                          }}
                          className="flex w-full items-center justify-between border-b border-line py-3 text-left hover:bg-black/5 dark:hover:bg-white/5 px-2 -mx-2 rounded-md"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-xl">{r.flag}</span>
                            <p className="text-sm text-ink">
                              {r.name} <span className="text-muted">{r.currency}</span>
                            </p>
                          </div>
                          {region === r.id && <span className="text-ink">✓</span>}
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex flex-col gap-3 rounded-lg bg-black/5 p-4 dark:bg-white/5">
                    <p className="font-serif text-sm text-plum">Delivery Details</p>
                    
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-muted">City</label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="rounded-md border border-line bg-white px-3 py-2 text-sm text-ink outline-none"
                      >
                        {activeCities.length > 0 ? activeCities.map((c) => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        )) : <option value="">No cities available</option>}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1 mt-2">
                      <label className="text-xs text-muted">Pinpoint Address</label>
                      <MapPicker onLocationSelect={(addr, zip) => {
                        setAddress(addr);
                        if (zip && !city) setCity(zip); // Just a quick way to show interaction
                      }} />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Or type e.g. Maximilianstraße 17"
                        className="mt-2 rounded-md border border-line bg-white px-3 py-2 text-sm text-ink outline-none"
                      />
                    </div>
                  </div>

                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
