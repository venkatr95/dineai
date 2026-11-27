import Link from "next/link";
import { CITIES } from "@dineai/config";
import { PagedList } from "@/components/list-pager";
import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "Cities" };

export default function CitiesPage() {
  return (
    <PublicShell>
      <h1 className="serif text-5xl text-plum">Cities</h1>
      <p className="mt-4 text-muted">Munich is open. The next cities take a note and wait.</p>
      <PagedList listClassName="mt-4 grid gap-3 sm:grid-cols-2">
        {CITIES.map((city) => (
          <li key={city.slug}>
            <Link href={`/cities/${city.slug}`} className="block rounded-[28px] border border-line bg-white p-5 hover:bg-peach">
              <span className="serif text-3xl text-plum">{city.name}</span>
              <span className="mt-1 block text-sm text-muted">{city.country} · {city.launched ? "Open" : "Waitlist"}</span>
            </Link>
          </li>
        ))}
      </PagedList>
    </PublicShell>
  );
}
