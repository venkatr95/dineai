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
    public status?: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: init?.credentials ?? "same-origin",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string };
    fallback?: TableFallback | null;
  };
  if (!response.ok) {
    const error = new ApiError(data.error?.message || "Request failed", data.error?.code, response.status);
    error.fallback = data.fallback?.restaurantId ? data.fallback : null;
    throw error;
  }
  return data as T;
}
