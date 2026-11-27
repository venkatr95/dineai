import React from "react";

interface SpinnerProps {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  label?: string;
  color?: "coral" | "plum" | "white" | "current";
}

const sizeClasses = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-10 w-10 border-3",
  xl: "h-14 w-14 border-4",
};

const colorClasses = {
  coral: "border-coral/25 border-t-coral",
  plum: "border-plum/25 border-t-plum",
  white: "border-white/25 border-t-white",
  current: "border-current/25 border-t-current",
};

export function Spinner({
  size = "md",
  className = "",
  label = "Loading...",
  color = "coral",
}: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`inline-flex items-center justify-center ${className}`}
    >
      <div
        className={`animate-spin rounded-full ${sizeClasses[size]} ${colorClasses[color]}`}
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function PageLoader({ label = "Loading page..." }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-4 py-16 text-center">
      <Spinner size="xl" color="coral" label={label} />
      {label ? (
        <p className="text-sm font-medium tracking-wide text-muted">{label}</p>
      ) : null}
    </div>
  );
}

export function ListLoader({
  count = 3,
  label = "Loading list...",
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12" aria-live="polite">
      <div className="flex items-center gap-3">
        <Spinner size="md" color="coral" label={label} />
        <span className="text-sm text-muted">{label}</span>
      </div>
      <div className="w-full space-y-3">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="h-20 w-full animate-pulse rounded-3xl bg-peach/40"
          />
        ))}
      </div>
    </div>
  );
}
