import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const KEY = "dineai_token";

function devMachineHost(): string | null {
  const raw = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost ?? null;
  if (!raw) return null;
  const host = raw.replace(/^[a-z]+:\/\//i, "").split(":")[0];
  if (!host || host === "localhost" || host === "127.0.0.1") return null;
  return host;
}

export function apiBase(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000").replace(/\/$/, "");
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    return configured;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  const host = devMachineHost();
  if (!local || !host) return configured;
  url.hostname = host;
  return url.toString().replace(/\/$/, "");
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (!token) {
    await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
    return;
  }
  await SecureStore.setItemAsync(KEY, token);
}

export interface TableFallback {
  restaurantId: string;
  restaurantName: string;
  position: number;
  matchScore: number;
  summary: string;
  date: string;
  time: string;
  requestedTime: string;
  partySize: number;
  occasion: string;
  searchId: string | null;
  sameTime: boolean;
  bookable: boolean;
  channel: "direct" | "whatsapp" | "email" | "phone" | "walk_in" | "ask";
  channelLabel: string;
  href: string;
}

export class ApiError extends Error {
  fallback: TableFallback | null = null;

  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getToken();
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string };
    fallback?: TableFallback | null;
  };
  if (!response.ok) {
    const error = new ApiError(data.error?.message || "Request failed", data.error?.code);
    error.fallback = data.fallback?.restaurantId ? data.fallback : null;
    throw error;
  }
  return data as T;
}

export async function apiText(path: string): Promise<string> {
  const token = await getToken();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBase()}${path}`, { headers });
  const text = await response.text();
  if (!response.ok) {
    let message = "Request failed";
    try {
      const data = JSON.parse(text) as { error?: { message?: string } };
      message = data.error?.message || message;
    } catch {
      message = text || message;
    }
    throw new ApiError(message);
  }
  return text;
}
