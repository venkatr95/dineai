import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl px-5 py-16">
      <div className="mb-8 flex justify-end">
        <ThemeToggle />
      </div>
      <h1 className="serif text-5xl text-plum">That page is not on the book.</h1>
      <p className="mt-4 text-muted">The link may be old, or the restaurant is unpublished.</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-coral px-5 py-3 text-white">
        Back home
      </Link>
    </main>
  );
}
