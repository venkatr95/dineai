import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "Cookies" };

export default function CookiesPage() {
  return (
    <PublicShell>
      <h1 className="serif text-5xl text-plum">Cookies</h1>
      <div className="mt-6 space-y-4 rounded-[28px] border border-line bg-white p-6 text-sm leading-6 text-ink">
        <p>The sign-in cookie keeps you logged in. It is required for reservations, saved restaurants, and settings.</p>
        <p>
          A preference in this browser remembers whether you accepted optional cookies. Optional cookies are not used for
          advertising. If error monitoring is configured, it receives technical failure reports, not the text of your searches.
        </p>
        <p>You can choose essential-only from the banner. The choice is stored on this device and recorded as a consent event.</p>
      </div>
    </PublicShell>
  );
}
