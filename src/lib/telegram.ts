import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export type TelegramKeyboardButton = { text: string; url?: string; callback_data?: string };
export type TelegramMarkup = { inline_keyboard: TelegramKeyboardButton[][] };

type TelegramApiResponse = { ok?: boolean; description?: string; result?: { username?: string } };

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || "https://humanity-one-wc35.vercel.app").replace(/\/$/, "");
const token = () => process.env.TELEGRAM_BOT_TOKEN;

/** Validate Telegram's secret header without leaking timing information. */
export function isValidTelegramWebhookSecret(received: string | null, expected: string | undefined) {
  if (!received || !expected) return false;
  const receivedBytes = Buffer.from(received, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  return receivedBytes.length === expectedBytes.length && crypto.timingSafeEqual(receivedBytes, expectedBytes);
}

export function hashTelegramCode(code: string) {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export async function createTelegramLink(userId: string) {
  const code = crypto.randomBytes(24).toString("base64url");
  await prisma.telegramLinkCode.deleteMany({ where: { userId, usedAt: null } });
  await prisma.telegramLinkCode.create({
    data: { codeHash: hashTelegramCode(code), userId, expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
  });
  const botUsername = process.env.TELEGRAM_BOT_USERNAME || "HumanityOneConnectBot";
  return { url: `https://t.me/${botUsername}?start=link_${code}`, expiresInMinutes: 15 };
}

export async function telegramApi(method: string, body: Record<string, unknown>) {
  const botToken = token();
  if (!botToken) return null;
  const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  return (await response.json().catch(() => null)) as TelegramApiResponse | null;
}

export async function sendTelegramMessage(chatId: string | number, text: string, replyMarkup?: TelegramMarkup) {
  return telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: replyMarkup,
    disable_web_page_preview: true,
  });
}

export async function notifyTelegramUser(userId: string, text: string, replyMarkup?: TelegramMarkup) {
  const identity = await prisma.telegramIdentity.findUnique({ where: { userId } });
  if (!identity || identity.isBlocked || !identity.notifications) return false;
  const result = await sendTelegramMessage(identity.chatId, text, replyMarkup);
  if (result?.ok === false && result.description?.toLowerCase().includes("blocked")) {
    await prisma.telegramIdentity.update({ where: { id: identity.id }, data: { isBlocked: true } }).catch(() => undefined);
  }
  return Boolean(result?.ok);
}

export function trackingUrl(path: string) {
  return `${appUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}
