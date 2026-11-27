import { createContext, useContext, type ReactNode } from "react";
import type { Screen, User } from "./types";

export type NavApi = {
  push: (screen: Screen) => void;
  back: () => void;
  replace: (screen: Screen) => void;
  tab: (name: "home" | "discover" | "saved" | "profile" | "bookings") => void;
};

export type SessionApi = {
  user: User | null;
  setUser: (user: User | null) => void;
  enter: (user: User) => void;
  signOut: () => void;
  pendingQuery: string;
  setPendingQuery: (query: string) => void;
  demo: boolean;
  setAfterAuth: (screen: Screen | null) => void;
};

const NavContext = createContext<NavApi | null>(null);
const SessionContext = createContext<SessionApi | null>(null);

export function NavProvider({ value, children }: { value: NavApi; children: ReactNode }) {
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function SessionProvider({ value, children }: { value: SessionApi; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useNav(): NavApi {
  const value = useContext(NavContext);
  if (!value) throw new Error("Navigation is unavailable.");
  return value;
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext);
  if (!value) throw new Error("Session is unavailable.");
  return value;
}
