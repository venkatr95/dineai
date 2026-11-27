"use client";

import { useState, type InputHTMLAttributes } from "react";

function EyeIcon({ slashed }: { slashed: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2.4" stroke="currentColor" strokeWidth="1.6" />
      {slashed ? <path d="M5 19 19 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /> : null}
    </svg>
  );
}

export function PasswordInput({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={shown ? "text" : "password"} className={`${className} pr-12`} />
      <button
        type="button"
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted"
        aria-label={shown ? `Hide ${label}` : `Show ${label}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setShown((current) => !current)}
      >
        <EyeIcon slashed={shown} />
      </button>
    </span>
  );
}
