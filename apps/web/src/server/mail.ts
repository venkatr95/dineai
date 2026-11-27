import { appUrl } from "./env";
import { log } from "./log";

export async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ delivered: boolean }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "DineAI <bookings@example.com>";
  if (!key) {
    log("info", "email.logged", { to: input.to, subject: input.subject, text: input.text });
    return { delivered: false };
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
  });
  if (!response.ok) {
    log("error", "email.failed", { status: response.status, body: await response.text() });
    return { delivered: false };
  }
  return { delivered: true };
}

export function verifyEmail(link: string): { subject: string; text: string; html: string } {
  return {
    subject: "Confirm your DineAI account",
    text: `Confirm your email to start getting tables: ${link}`,
    html: `<p>Confirm your email to start getting tables.</p><p><a href="${link}">Verify email</a></p>`,
  };
}

export function resetEmail(link: string): { subject: string; text: string; html: string } {
  return {
    subject: "Reset your DineAI password",
    text: `Reset your password: ${link}`,
    html: `<p>Reset your password.</p><p><a href="${link}">Choose a new password</a></p>`,
  };
}

export function magicEmail(link: string): { subject: string; text: string; html: string } {
  return {
    subject: "Your DineAI sign-in link",
    text: `Sign in: ${link}`,
    html: `<p>This link signs you in to DineAI.</p><p><a href="${link}">Sign in</a></p>`,
  };
}

export function bookingEmail(input: {
  name: string;
  restaurant: string;
  when: string;
  party: number;
  reference: string;
  id: string;
}): { subject: string; text: string; html: string } {
  const link = `${appUrl()}/app/bookings/${input.id}`;
  return {
    subject: `Table held at ${input.restaurant}`,
    text: `${input.name}, your table for ${input.party} at ${input.restaurant} is ${input.when}. Reference ${input.reference}. ${link}`,
    html: `<p>${input.name}, your table for ${input.party} at <strong>${input.restaurant}</strong> is confirmed for ${input.when}.</p><p>Reference ${input.reference}.</p><p><a href="${link}">View booking</a></p>`,
  };
}

export function restaurantBookingEmail(input: {
  restaurant: string;
  name: string;
  when: string;
  party: number;
  reference: string;
}): { subject: string; text: string; html: string } {
  return {
    subject: `New Reservation: ${input.party} guests on ${input.when}`,
    text: `You have a new reservation at ${input.restaurant}.\n\nGuest: ${input.name}\nParty size: ${input.party}\nTime: ${input.when}\nReference: ${input.reference}`,
    html: `<p>You have a new reservation at <strong>${input.restaurant}</strong>.</p><ul><li><strong>Guest:</strong> ${input.name}</li><li><strong>Party size:</strong> ${input.party}</li><li><strong>Time:</strong> ${input.when}</li><li><strong>Reference:</strong> ${input.reference}</li></ul>`,
  };
}

export function reminderEmail(restaurant: string, when: string): { subject: string; text: string; html: string } {
  return {
    subject: `Tonight: ${restaurant}`,
    text: `Your table at ${restaurant} is ${when}.`,
    html: `<p>Your table at <strong>${restaurant}</strong> is ${when}.</p>`,
  };
}
