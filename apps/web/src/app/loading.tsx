import { ThemeToggle } from "@/components/theme-toggle";

export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ivory/70 backdrop-blur-sm">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-t-2 border-coral"></div>
    </div>
  );
}
