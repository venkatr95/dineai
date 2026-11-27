"use client";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import { QUICK_PROMPTS } from "@dineai/config";
import { SiteFooter, SiteHeader } from "@/components/brand";

const prompts = QUICK_PROMPTS;

export default function HomePage() {
  const { t } = useTranslation();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "DineAI",
            description: "Describe the night you want. DineAI matches it to your taste and books an open table.",
            url: process.env.APP_URL || "http://localhost:3000",
          }),
        }}
      />
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-5 pb-16">
        <section className="grid items-end gap-10 pt-8 lg:grid-cols-[1.2fr_0.8fr] lg:pt-16">
          <div>
            <p className="text-sm uppercase tracking-[0.22em] text-coral">{t("web.munich_tonight")}</p>
            <h1 className="serif mt-4 max-w-xl text-5xl leading-[0.95] text-plum sm:text-7xl">
              Find somewhere you&apos;ll love.
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted">
              Tell us what kind of experience you&apos;re looking for. DineAI turns that into a short list,
              with an honest match score and a table you can actually book.
            </p>
            <form action="/signup" className="composer mt-8 p-3 sm:p-4">
              <label className="sr-only" htmlFor="wish">
                What are you in the mood for?
              </label>
              <textarea
                id="wish"
                name="q"
                rows={3}
                placeholder={t("web.placeholder")}
                className="w-full resize-none bg-transparent px-3 py-2 text-lg outline-none placeholder:text-muted/70"
              />
              <div className="flex items-center justify-between px-2 pb-1">
                <span className="text-xs text-muted">{t("web.no_filter")}</span>
                <button className="rounded-full bg-coral px-5 py-3 text-sm font-medium text-white" type="submit">
                  Find my table
                </button>
              </div>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">
              {prompts.map((prompt) => (
                <Link
                  key={prompt.id}
                  href={`/signup?q=${encodeURIComponent(prompt.query)}`}
                  className="rounded-full bg-peach px-3 py-2 text-sm text-plum"
                >
                  {prompt.emoji} {prompt.label}
                </Link>
              ))}
            </div>
          </div>
          <aside className="card-rise rounded-[32px] bg-plum p-6 text-peach shadow-card">
            <p className="text-xs uppercase tracking-[0.18em] text-coral">{t("web.match_not_rating")}</p>
            <p className="serif mt-4 text-5xl text-white">94% match</p>
            <p className="serif mt-2 text-3xl text-white">Le Jardin</p>
            <p className="mt-1 text-sm text-peach/70">French · €€€ · Lehel</p>
            <p className="mt-5 text-sm leading-relaxed">
              Quiet, intimate, and French — the three things you keep asking for. A typical dinner sits inside
              your €70 ceiling. Wine is the point of the list.
            </p>
            <div className="mt-6 flex gap-2">
              {["19:15", "19:30", "20:00"].map((time) => (
                <span key={time} className="rounded-full bg-white/10 px-3 py-2 text-sm text-white">
                  {time}
                </span>
              ))}
            </div>
            <p className="mt-6 text-xs text-peach/60">AI Match is personal. It is not a quality score.</p>
          </aside>
        </section>
        <section className="mt-20 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {[
            [t("web.say_plainly"), t("web.say_desc")],
            [t("web.ranked"), t("web.ranked_desc")],
            [t("web.then_book"), t("web.book_desc")],
            [t("web.open_now"), t("web.open_desc")],
          ].map(([title, body]) => (
            <article key={title} className="rounded-[28px] border border-line bg-white p-6">
              <h2 className="serif text-3xl text-plum">{title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">{body}</p>
            </article>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
