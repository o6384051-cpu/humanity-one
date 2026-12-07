import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/prisma";
import { beneficiaryBucket, beneficiaryS3 } from "@/lib/beneficiary-file-storage";
import { hashTelegramCode, isValidTelegramWebhookSecret, sendTelegramMessage, trackingUrl } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TelegramPhoto = { file_id: string; file_size?: number; width?: number; height?: number };
type TelegramDocument = { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
type TelegramMessage = { text?: string; caption?: string; photo?: TelegramPhoto[]; document?: TelegramDocument; chat?: { id?: number; type?: string }; from?: { id?: number; first_name?: string; username?: string } };
type TelegramCallbackQuery = { id?: string; data?: string; message?: TelegramMessage };
type TelegramUpdate = { update_id?: number; message?: TelegramMessage; callback_query?: TelegramCallbackQuery };

type Markup = { inline_keyboard: { text: string; url?: string; callback_data?: string }[][] };
const base = () => (process.env.NEXT_PUBLIC_APP_URL || "https://humanity-one-wc35.vercel.app").replace(/\/$/, "");
const mainMenu = (): Markup => ({ inline_keyboard: [
  [{ text: "🆘 طلب مساعدة", url: `${base()}/beneficiary` }, { text: "💼 الفرص والوظائف", url: `${base()}/jobs` }],
  [{ text: "📌 متابعة طلب", callback_data: "status_help" }, { text: "📨 الدعم", callback_data: "support" }],
  [{ text: "🔔 الإشعارات", callback_data: "notifications" }, { text: "🌐 فتح المنصة", url: base() }],
] });
const backMenu = (): Markup => ({ inline_keyboard: [[{ text: "⬅️ القائمة الرئيسية", callback_data: "menu" }]] });

function statusLabel(status: string) {
  return ({ PENDING: "تم الاستلام", IN_REVIEW: "قيد المراجعة", APPROVED: "تمت الموافقة", REJECTED: "لم تتم الموافقة", CLOSED: "مغلق" } as Record<string, string>)[status] || status;
}
function supportCode() { return `SUP-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`; }
const MAX_SUPPORT_ATTACHMENT_BYTES = 4 * 1024 * 1024;

function detectAttachmentMime(bytes: Buffer): "application/pdf" | "image/png" | "image/jpeg" | null {
  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

async function downloadTelegramAttachment(fileId: string, suggestedName: string, declaredMime?: string) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) throw new Error("Telegram is not configured");
  const fileResponse = await fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`, { signal: AbortSignal.timeout(8000) });
  const fileInfo = await fileResponse.json() as { ok?: boolean; result?: { file_path?: string } };
  if (!fileInfo.ok || !fileInfo.result?.file_path) throw new Error("Telegram file lookup failed");
  const response = await fetch(`https://api.telegram.org/file/bot${botToken}/${fileInfo.result.file_path}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Telegram file download failed");
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > MAX_SUPPORT_ATTACHMENT_BYTES) throw new Error("Attachment too large");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1 || bytes.length > MAX_SUPPORT_ATTACHMENT_BYTES) throw new Error("Attachment too large");
  const mimeType = detectAttachmentMime(bytes);
  if (!mimeType || (declaredMime && !["application/pdf", "image/png", "image/jpeg"].includes(declaredMime) && declaredMime !== "image/jpeg")) throw new Error("Unsupported attachment type");
  const safeName = suggestedName.replaceAll("/", "_").replaceAll("\\", "_").slice(0, 120) || "telegram-attachment";
  return { bytes, mimeType, safeName };
}

async function saveSupportAttachment(messageId: string, userId: string, fileId: string, fileName: string, declaredMime?: string) {
  const file = await downloadTelegramAttachment(fileId, fileName, declaredMime);
  const id = crypto.randomUUID();
  const objectKey = `support/${userId}/${messageId}/${id}`;
  try {
    await beneficiaryS3().send(new PutObjectCommand({ Bucket: beneficiaryBucket(), Key: objectKey, Body: file.bytes, ContentLength: file.bytes.length, ContentType: file.mimeType, Metadata: { owner: userId, message: messageId } }));
    return await prisma.mailAttachment.create({ data: { id, messageId, originalName: file.safeName, objectKey, mimeType: file.mimeType, size: file.bytes.length, telegramFileId: fileId } });
  } catch (error) {
    try { await beneficiaryS3().send(new DeleteObjectCommand({ Bucket: beneficiaryBucket(), Key: objectKey })); } catch { /* keep the original failure */ }
    throw error;
  }
}

async function identityFor(chatId: number) {
  return prisma.telegramIdentity.findFirst({ where: { chatId: String(chatId) } });
}

async function handleSupportAttachment(chatId: number, message: TelegramMessage, identity: NonNullable<Awaited<ReturnType<typeof identityFor>>>) {
  const photo = message.photo?.at(-1);
  const document = message.document;
  if (!photo && !document) return false;
  const fileId = photo?.file_id || document?.file_id;
  if (!fileId) return false;
  let ticketId: string | null = null;
  try {
    const ticket = await prisma.mailMessage.create({ data: { trackingCode: supportCode(), senderName: identity.firstName || "مستخدم Telegram", department: "support", subject: "مرفق دعم من Telegram", body: message.caption?.trim() || "أرسل المستخدم مرفقًا عبر Telegram.", status: "NEW", direction: "INBOUND", senderUserId: identity.userId } });
    ticketId = ticket.id;
    await saveSupportAttachment(ticket.id, identity.userId, fileId, document?.file_name || (photo ? "telegram-photo.jpg" : "telegram-attachment"), document?.mime_type);
    await prisma.telegramIdentity.update({ where: { id: identity.id }, data: { awaitingSupport: false } });
    await sendTelegramMessage(chatId, `تم استلام المرفق داخل تذكرة الدعم.\n\nرقم المتابعة: ${ticket.trackingCode}\n\nسيظهر المرفق لفريق الدعم داخل لوحة الإدارة.`, backMenu());
  } catch {
    if (ticketId) await prisma.mailMessage.delete({ where: { id: ticketId } }).catch(() => undefined);
    await sendTelegramMessage(chatId, "تعذر حفظ المرفق. المسموح PDF أو PNG أو JPG وبحد أقصى 4 ميجابايت. أعد المحاولة أو أرسل رسالة نصية.", backMenu());
  }
  return true;
}

async function linkFromCode(code: string, chatId: number, message: TelegramMessage) {
  const record = await prisma.telegramLinkCode.findFirst({ where: { codeHash: hashTelegramCode(code), usedAt: null, expiresAt: { gt: new Date() } } });
  if (!record) { await sendTelegramMessage(chatId, "رابط الربط غير صالح أو انتهت صلاحيته. أنشئ رابطًا جديدًا من حسابك داخل المنصة.", backMenu()); return; }
  await prisma.$transaction(async (tx) => {
    await tx.telegramIdentity.deleteMany({ where: { OR: [{ userId: record.userId }, { chatId: String(chatId) }] } });
    await tx.telegramIdentity.create({ data: { telegramUserId: String(message.from?.id || chatId), chatId: String(chatId), username: message.from?.username, firstName: message.from?.first_name, userId: record.userId } });
    await tx.telegramLinkCode.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  });
  await sendTelegramMessage(chatId, "تم ربط حساب Telegram بحساب HUMANITY ONE بنجاح. ستصلك تحديثات طلباتك هنا، ويمكنك استخدام /myrequests للمتابعة.", mainMenu());
}

async function handleText(chatId: number, message: TelegramMessage, text: string) {
  if (text.startsWith("/start link_")) return linkFromCode(text.slice("/start link_".length).trim(), chatId, message);
  if (text === "/start" || text === "/menu" || text === "القائمة") {
    return sendTelegramMessage(chatId, "مرحبًا بك في HUMANITY ONE CONNECT. اختر الخدمة المطلوبة:", mainMenu());
  }
  const identity = await identityFor(chatId);
  if (identity?.awaitingSupport && !text.startsWith("/")) {
    const ticket = await prisma.mailMessage.create({ data: { trackingCode: supportCode(), senderName: identity.firstName || "مستخدم Telegram", department: "support", subject: "رسالة دعم من Telegram", body: text, status: "NEW", direction: "INBOUND", senderUserId: identity.userId } });
    await prisma.telegramIdentity.update({ where: { id: identity.id }, data: { awaitingSupport: false } });
    return sendTelegramMessage(chatId, `تم إرسال رسالتك إلى فريق الدعم.\n\nرقم المتابعة: ${ticket.trackingCode}\n\nاستخدم /ticket ${ticket.trackingCode} لمعرفة الحالة.`, backMenu());
  }
  if (text === "/help") return sendTelegramMessage(chatId, ["الأوامر المتاحة:", "/start — بدء الاستخدام", "/menu — القائمة", "/link — طريقة ربط الحساب", "/myrequests — طلباتك", "/status HO-XXXXXXXX — متابعة طلب", "/support — رسالة للدعم", "/ticket SUP-XXXXXXXX — متابعة الدعم", "/notifications — تشغيل/إيقاف الإشعارات", "/unlink — إلغاء الربط"].join("\n"), backMenu());
  if (text === "/link") return sendTelegramMessage(chatId, `لربط الحساب، سجّل الدخول إلى المنصة ثم اطلب رابطًا مؤقتًا من صفحة المستفيد.\n\n${trackingUrl("/beneficiary")}`, backMenu());
  if (text === "/unlink") {
    if (!identity) return sendTelegramMessage(chatId, "لا يوجد حساب Telegram مربوط بهذا الحساب.", backMenu());
    await prisma.telegramIdentity.delete({ where: { id: identity.id } });
    return sendTelegramMessage(chatId, "تم إلغاء ربط Telegram. ستبقى بياناتك وطلباتك محفوظة داخل المنصة.", backMenu());
  }
  if (!identity) return sendTelegramMessage(chatId, "للوصول إلى طلباتك، اربط حسابك أولًا من منصة HUMANITY ONE. استخدم /link لمعرفة الطريقة.", mainMenu());
  if (text === "/myrequests") {
    const requests = await prisma.assistanceRequest.findMany({ where: { userId: identity.userId }, orderBy: { createdAt: "desc" }, take: 5, select: { trackingCode: true, status: true, createdAt: true } });
    if (!requests.length) return sendTelegramMessage(chatId, "لا توجد طلبات مساعدة مرتبطة بحسابك حتى الآن.", mainMenu());
    return sendTelegramMessage(chatId, ["طلباتك الأخيرة:", ...requests.map(r => `${r.trackingCode} — ${statusLabel(r.status)}`), "", "للتفاصيل: /status HO-XXXXXXXX"].join("\n"), mainMenu());
  }
  const statusMatch = text.match(/^\/status\s+(HO-[A-Z0-9]+)$/i);
  if (statusMatch) {
    const request = await prisma.assistanceRequest.findFirst({ where: { trackingCode: statusMatch[1].toUpperCase(), userId: identity.userId }, select: { trackingCode: true, status: true, updatedAt: true, adminNote: true } });
    if (!request) return sendTelegramMessage(chatId, "لم نجد طلبًا بهذا الرقم ضمن حسابك. استخدم /myrequests لعرض أرقامك.", backMenu());
    return sendTelegramMessage(chatId, [`حالة طلب المساعدة`, `رقم المتابعة: ${request.trackingCode}`, `الحالة: ${statusLabel(request.status)}`, `آخر تحديث: ${request.updatedAt.toLocaleString("ar-EG")}`, request.adminNote ? `ملاحظة الفريق: ${request.adminNote}` : "", "", "التفاصيل الكاملة والملفات تبقى داخل الموقع.",].filter(Boolean).join("\n"), { inline_keyboard: [[{ text: "فتح حسابي بأمان", url: trackingUrl("/beneficiary") }], [{ text: "القائمة الرئيسية", callback_data: "menu" }]] });
  }
  if (text === "/support") {
    await prisma.telegramIdentity.update({ where: { id: identity.id }, data: { awaitingSupport: true } });
    return sendTelegramMessage(chatId, "اكتب رسالتك الآن في رسالة واحدة. لا ترسل كلمات مرور أو مستندات حساسة عبر Telegram.\n\nللإلغاء استخدم /menu.", backMenu());
  }
  const ticketMatch = text.match(/^\/ticket\s+(SUP-[A-Z0-9]+)$/i);
  if (ticketMatch) {
    const ticket = await prisma.mailMessage.findFirst({ where: { trackingCode: ticketMatch[1].toUpperCase(), senderUserId: identity.userId, parentId: null }, select: { trackingCode: true, status: true, createdAt: true, replies: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, createdAt: true } } } });
    if (!ticket) return sendTelegramMessage(chatId, "لم نجد تذكرة دعم بهذا الرقم ضمن حسابك.", backMenu());
    return sendTelegramMessage(chatId, [`تذكرة الدعم: ${ticket.trackingCode}`, `الحالة: ${ticket.status}`, `تاريخ الإرسال: ${ticket.createdAt.toLocaleString("ar-EG")}`, ticket.replies[0] ? `آخر رد: ${ticket.replies[0].body}` : "لا يوجد رد بعد."].join("\n"), backMenu());
  }
  if (text === "/notifications") {
    const updated = await prisma.telegramIdentity.update({ where: { id: identity.id }, data: { notifications: !identity.notifications }, select: { notifications: true } });
    return sendTelegramMessage(chatId, `إشعارات Telegram الآن: ${updated.notifications ? "مفعّلة" : "متوقفة"}.`, mainMenu());
  }
  return sendTelegramMessage(chatId, "لم أفهم الأمر. استخدم /help أو افتح القائمة الرئيسية.", mainMenu());
}

async function handleIncomingMessage(chatId: number, message: TelegramMessage) {
  const identity = await identityFor(chatId);
  if (identity?.awaitingSupport && (message.photo?.length || message.document)) {
    await handleSupportAttachment(chatId, message, identity);
    return;
  }
  if (message.text?.trim()) await handleText(chatId, message, message.text.trim());
  else if (message.photo?.length || message.document) await sendTelegramMessage(chatId, "لإرسال مرفق، ابدأ أولًا بالأمر /support ثم أرسل صورة أو مستندًا.", mainMenu());
}

async function callback(chatId: number, query: TelegramCallbackQuery) {
  if (query.id) await import("@/lib/telegram").then(({ telegramApi }) => telegramApi("answerCallbackQuery", { callback_query_id: query.id }));
  const identity = await identityFor(chatId);
  if (query.data === "menu") return sendTelegramMessage(chatId, "القائمة الرئيسية:", mainMenu());
  if (query.data === "support") return handleText(chatId, { from: query.message?.from }, "/support");
  if (query.data === "notifications" && identity) return handleText(chatId, { from: query.message?.from }, "/notifications");
  if (query.data === "status_help") return sendTelegramMessage(chatId, identity ? "استخدم الأمر /myrequests لعرض أرقام المتابعة، ثم /status HO-XXXXXXXX للتفاصيل." : "اربط حسابك أولًا باستخدام /link.", backMenu());
  return sendTelegramMessage(chatId, "استخدم /help لعرض المساعدة.", backMenu());
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!isValidTelegramWebhookSecret(req.headers.get("x-telegram-bot-api-secret-token"), expectedSecret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  if (update?.update_id == null) return NextResponse.json({ ok: true });
  try {
    await prisma.telegramEvent.create({ data: { updateId: String(update.update_id), eventType: update.callback_query ? "callback_query" : "message", processedAt: new Date() } });
  } catch { return NextResponse.json({ ok: true }); }
  const message = update.message;
  const callbackQuery = update.callback_query;
  const chatId = message?.chat?.id || callbackQuery?.message?.chat?.id;
  if (!chatId) return NextResponse.json({ ok: true });
  try { if (callbackQuery) await callback(chatId, callbackQuery); else if (message) await handleIncomingMessage(chatId, message); } catch { /* Telegram must receive 200 to avoid endless retries. */ }
  return NextResponse.json({ ok: true });
}
