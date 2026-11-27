import { SiteFooter, SiteHeader } from "@/components/brand";

export function PublicShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className={`mx-auto w-full px-5 py-8 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
