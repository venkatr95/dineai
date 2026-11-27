import Link from "next/link";
import { RegionSelector } from "@/components/region-selector";
import { ThemeToggle } from "@/components/theme-toggle";

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className={`serif text-2xl tracking-tight ${light ? "text-white" : "text-plum"}`}>
      DineAI
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-ivory/80 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-3">
        <Wordmark />
        <nav className="flex flex-wrap items-center justify-end gap-1 text-sm sm:gap-3">
          <RegionSelector />
          <Link href="/cities/munich" className="hidden text-muted hover:text-plum md:inline">
            Munich
          </Link>
          <Link href="/pricing" className="hidden text-muted hover:text-plum sm:inline">
            Pricing
          </Link>
          <ThemeToggle />
          <Link href="/login" className="hidden px-1 text-plum sm:inline">
            Sign in
          </Link>
          <Link href="/signup" className="rounded-full bg-coral px-4 py-2 font-medium text-white">
            Get a table
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-plum text-peach">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-4">
        <div>
          <p className="serif text-3xl text-white">DineAI</p>
          <p className="mt-3 text-sm text-peach/80">Tell us the night. We find the room and a table.</p>
        </div>
        <div className="text-sm">
          <p className="text-white">Product</p>
          <div className="mt-3 flex flex-col gap-2">
            <Link href="/cities/munich">Munich</Link>
            <Link href="/pricing">Plus</Link>
            <Link href="/signup">Create an account</Link>
          </div>
        </div>
        <div className="text-sm">
          <p className="text-white">Cities next</p>
          <Link className="mt-3 inline-block text-peach/80" href="/cities">
            Berlin, Vienna, Zurich, Amsterdam
          </Link>
        </div>
        <div className="text-sm">
          <p className="text-white">Legal</p>
          <div className="mt-3 flex flex-col gap-2">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/cookies">Cookies</Link>
            <Link href="/faq">FAQ</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
