import { SignJWT, jwtVerify } from "jose";
import type { Actor, ChannelConnection, ChannelProvider, ReservationRequest } from "../domain";
import { appUrl, sessionSecret } from "../env";
import { HttpError } from "../errors";
import type { Store } from "../store";
import { newId } from "../store/demo";
import { requireUser } from "./accounts";

const PROVIDERS: ChannelProvider[] = ["gmail", "outlook", "whatsapp"];

export function isChannelProvider(value: string): value is ChannelProvider {
  return PROVIDERS.includes(value as ChannelProvider);
}

export function channelReady(provider: ChannelProvider): boolean {
  if (provider === "gmail") return Boolean(process.env.GOOGLE_GMAIL_CLIENT_ID && process.env.GOOGLE_GMAIL_CLIENT_SECRET);
  if (provider === "outlook") return Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET);
  return Boolean(process.env.WHATSAPP_BUSINESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export function publicConnection(row: ChannelConnection) {
  return { provider: row.provider, accountLabel: row.accountLabel, status: row.status };
}

function redirectUri(): string {
  return `${appUrl()}/api/auth/channel/callback`;
}

function assertOwnAccount(label: string) {
  const lowered = label.toLowerCase();
  if (lowered.includes("@dineai.com") || lowered.includes("@dineai.app")) {
    throw new HttpError(400, "invalid_account", "Send from your own account. DineAI will not send from admin@dineai.com.");
  }
}

export async function listConnections(store: Store, actor: Actor | null) {
  const user = requireUser(actor);
  const rows = await store.listChannelConnections(user.id);
  return {
    connections: rows.map(publicConnection),
    available: {
      gmail: channelReady("gmail"),
      outlook: channelReady("outlook"),
      whatsapp: channelReady("whatsapp"),
    },
  };
}

export async function startChannelConnect(store: Store, actor: Actor | null, provider: ChannelProvider) {
  const user = requireUser(actor);
  if (!channelReady(provider)) {
    return {
      available: false as const,
      url: null,
      message:
        provider === "whatsapp"
          ? "WhatsApp Business is not configured on this server. You can still open WhatsApp yourself."
          : `${provider === "gmail" ? "Gmail" : "Outlook"} is not configured on this server. You can still open your own mail app.`,
    };
  }
  if (provider === "whatsapp") {
    const now = new Date().toISOString();
    const label = process.env.WHATSAPP_DISPLAY_NUMBER || "WhatsApp Business";
    assertOwnAccount(label);
    await store.saveChannelConnection({
      id: newId(),
      userId: user.id,
      provider,
      accountLabel: label,
      status: "connected",
      accessToken: "",
      refreshToken: "",
      expiresAt: null,
      createdAt: now,
      updatedAt: now,
    });
    return { available: true as const, url: null, message: "WhatsApp Business can send after you confirm each message." };
  }
  const state = await new SignJWT({ provider })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setExpirationTime("10m")
    .sign(sessionSecret());
  const url =
    provider === "gmail"
      ? `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
          client_id: process.env.GOOGLE_GMAIL_CLIENT_ID ?? "",
          redirect_uri: redirectUri(),
          response_type: "code",
          scope: "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
          access_type: "offline",
          prompt: "consent",
          state,
        })}`
      : `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${new URLSearchParams({
          client_id: process.env.MICROSOFT_CLIENT_ID ?? "",
          redirect_uri: redirectUri(),
          response_type: "code",
          scope: "offline_access User.Read Mail.Send",
          state,
        })}`;
  return { available: true as const, url, message: "Continue in the provider window, then confirm every send." };
}

export async function finishChannelConnect(store: Store, code: string, state: string, fetchImpl: typeof fetch = fetch) {
  const { payload } = await jwtVerify(state, sessionSecret());
  const provider = String(payload.provider || "");
  const userId = payload.sub;
  if (!userId || !isChannelProvider(provider) || provider === "whatsapp") {
    throw new HttpError(400, "invalid", "That connection link is not valid.");
  }
  const token = await exchangeCode(provider, code, fetchImpl);
  const label = await accountLabel(provider, token.accessToken, fetchImpl);
  assertOwnAccount(label);
  const now = new Date().toISOString();
  await store.saveChannelConnection({
    id: newId(),
    userId,
    provider,
    accountLabel: label,
    status: "connected",
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: token.expiresAt,
    createdAt: now,
    updatedAt: now,
  });
}

export async function disconnectChannel(store: Store, actor: Actor | null, provider: ChannelProvider) {
  const user = requireUser(actor);
  await store.deleteChannelConnection(user.id, provider);
}

export async function deliverReservation(
  store: Store,
  userId: string,
  request: ReservationRequest,
  fetchImpl: typeof fetch = fetch,
  preferred?: ChannelProvider | null,
): Promise<{ id: string }> {
  if (request.channel !== "email" && request.channel !== "whatsapp") {
    throw new HttpError(400, "invalid", "Only email and WhatsApp can be sent from a connected account.");
  }
  if (!request.recipient.trim() || !request.message.trim()) {
    throw new HttpError(400, "invalid", "The message needs a recipient and a body.");
  }
  const rows = await store.listChannelConnections(userId);
  const provider =
    preferred && rows.some((row) => row.provider === preferred)
      ? preferred
      : request.channel === "whatsapp"
        ? "whatsapp"
        : rows.find((row) => row.provider === "gmail")?.provider ?? rows.find((row) => row.provider === "outlook")?.provider ?? null;
  const connection = rows.find((row) => row.provider === provider);
  if (!connection || !provider) {
    throw new HttpError(409, "channel_not_connected", "Connect your own Gmail, Outlook, or WhatsApp Business before sending. Nothing was sent.");
  }
  assertOwnAccount(connection.accountLabel);
  const sent =
    provider === "gmail"
      ? await sendGmail(connection, request, fetchImpl)
      : provider === "outlook"
        ? await sendOutlook(connection, request, fetchImpl)
        : await sendWhatsApp(connection, request, fetchImpl);
  await store.track({
    id: newId(),
    userId,
    name: "channel_sent",
    properties: { schema: 1, platform: "api", provider, requestId: request.id },
    createdAt: new Date().toISOString(),
  });
  return sent;
}

async function exchangeCode(provider: "gmail" | "outlook", code: string, fetchImpl: typeof fetch) {
  const body = new URLSearchParams({
    code,
    redirect_uri: redirectUri(),
    grant_type: "authorization_code",
  });
  if (provider === "gmail") {
    body.set("client_id", process.env.GOOGLE_GMAIL_CLIENT_ID ?? "");
    body.set("client_secret", process.env.GOOGLE_GMAIL_CLIENT_SECRET ?? "");
  } else {
    body.set("client_id", process.env.MICROSOFT_CLIENT_ID ?? "");
    body.set("client_secret", process.env.MICROSOFT_CLIENT_SECRET ?? "");
  }
  const response = await fetchImpl(
    provider === "gmail" ? "https://oauth2.googleapis.com/token" : "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body },
  );
  if (!response.ok) throw new HttpError(502, "oauth", "The mail provider did not finish connecting.");
  const json = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!json.access_token) throw new HttpError(502, "oauth", "The mail provider did not return a token.");
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? "",
    expiresAt: json.expires_in ? new Date(Date.now() + json.expires_in * 1000).toISOString() : null,
  };
}

async function accountLabel(provider: "gmail" | "outlook", accessToken: string, fetchImpl: typeof fetch) {
  if (provider === "gmail") {
    const response = await fetchImpl("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new HttpError(502, "oauth", "Gmail did not share the account address.");
    const json = (await response.json()) as { emailAddress?: string };
    if (!json.emailAddress) throw new HttpError(502, "oauth", "Gmail did not share the account address.");
    return json.emailAddress;
  }
  const response = await fetchImpl("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new HttpError(502, "oauth", "Outlook did not share the account address.");
  const json = (await response.json()) as { mail?: string; userPrincipalName?: string };
  const label = json.mail || json.userPrincipalName;
  if (!label) throw new HttpError(502, "oauth", "Outlook did not share the account address.");
  return label;
}

async function sendGmail(connection: ChannelConnection, request: ReservationRequest, fetchImpl: typeof fetch) {
  const raw = [
    `From: ${connection.accountLabel}`,
    `To: ${request.recipient}`,
    `Subject: ${request.subject || "Reservation request"}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    request.message,
  ].join("\r\n");
  const response = await fetchImpl("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${connection.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(raw).toString("base64url") }),
  });
  if (!response.ok) throw new HttpError(502, "send_failed", "Gmail did not accept the message. Nothing is marked sent.");
  const json = (await response.json()) as { id?: string };
  return { id: json.id || "gmail" };
}

async function sendOutlook(connection: ChannelConnection, request: ReservationRequest, fetchImpl: typeof fetch) {
  const response = await fetchImpl("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: { Authorization: `Bearer ${connection.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        subject: request.subject || "Reservation request",
        body: { contentType: "Text", content: request.message },
        toRecipients: [{ emailAddress: { address: request.recipient } }],
      },
      saveToSentItems: true,
    }),
  });
  if (!response.ok) throw new HttpError(502, "send_failed", "Outlook did not accept the message. Nothing is marked sent.");
  return { id: "outlook" };
}

async function sendWhatsApp(connection: ChannelConnection, request: ReservationRequest, fetchImpl: typeof fetch) {
  const token = process.env.WHATSAPP_BUSINESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId || connection.status !== "connected") {
    throw new HttpError(409, "channel_not_connected", "WhatsApp Business is not authorized. Nothing was sent.");
  }
  const to = request.recipient.replace(/[^\d]/g, "");
  const response = await fetchImpl(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: request.message },
    }),
  });
  if (!response.ok) throw new HttpError(502, "send_failed", "WhatsApp did not accept the message. Nothing is marked sent.");
  const json = (await response.json()) as { messages?: { id?: string }[] };
  return { id: json.messages?.[0]?.id || "whatsapp" };
}
