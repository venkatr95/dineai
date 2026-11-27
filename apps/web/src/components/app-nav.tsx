"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AppNavLink({ href, label, mobile = false }: { href: string; label: string; mobile?: boolean }) {
  const path = usePathname();
  const on = href === "/app" ? path === "/app" : path === href || path.startsWith(`${href}/`);
  if (mobile) {
    return (
      <Link href={href} className={`rounded-full px-1 py-2 ${on ? "bg-coral font-semibold text-white" : "text-plum"}`}>
        {label}
      </Link>
    );
  }
  return (
    <Link href={href} className={`block rounded-2xl px-3 py-1.5 ${on ? "bg-plum text-white" : "text-ink hover:bg-peach"}`}>
      {label}
    </Link>
  );
}
