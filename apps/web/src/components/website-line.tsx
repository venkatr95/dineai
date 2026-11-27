export function websiteLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const label = value.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
  return label || null;
}

/** Host name for a food-place website. `linked` is safe only outside another link. */
export function WebsiteLine({ href, linked = false }: { href: string | null | undefined; linked?: boolean }) {
  const label = websiteLabel(href);
  if (!href || !label) return null;
  if (!linked) return <span className="mt-1 block text-sm text-plum">Website · {label}</span>;
  return (
    <a className="mt-2 inline-block text-sm text-plum underline" href={href} target="_blank" rel="noopener noreferrer">
      Website · {label}
    </a>
  );
}
