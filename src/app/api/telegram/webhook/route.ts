import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TelegramChat = { id?: number; type?: string };
type TelegramMessage = { text?: string; chat?: TelegramChat; from?: { first_name?: string } };
type TelegramCallbackQuery = { id?: string; data?: string; message?: TelegramMessage };
type TelegramUpdate = { message?: TelegramMessage; callback_query?: TelegramCallbackQuery };
type TelegramKeyboardButton = { text: string; url?: string; callback_data?: string };

type TelegramApiResponse = { ok?: boolean; description?: string };

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://humanity-one-wc35.vercel.app").replace(/\/$/, "");
}

function menuKeyboard(): { inline_keyboard: TelegramKeyboardButton[][] } {
  const base = appUrl();
  return {
    inline_keyboard: [
      [
        { text: "🆘 طلب مساعدة", url: `${base}/beneficiary` },
        { text: "💼 الفرص والوظائف", url: `${base}/jobs` },
      ],
      [
        { text: "🤝 المنظمات والشراكات", url: `${base}/organizations` },
        { text: "🧠 المساعد الذكي", url: `${base}/ai-core` },
      ],
      [
        { text: "📨 التواصل مع الدعم", callback_data: "support" },
        { text: "ℹ️ كيف تعمل المنصة؟", callback_data: "about" },
      ],
      [{ text: "🌐 فتح HUMANITY ONE", url: base }],
    ],
  };
}

function helpKeyboard(): { inline_keyboard: TelegramKeyboardButton[][] } {
  return {
    inline_keyboard: [
      [{ text: "⬅️ القائمة الرئيسية", callback_data: "menu" }],
      [{ text: "📨 التواصل مع الدعم", callback_data: "support" }],
    ],
  };
}

async function telegramApi(method: string, body: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;

  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  return (await response.json().catch(() => null)) as TelegramApiResponse | null;
}

async function sendMessage(chatId: number, text: string, replyMarkup?: { inline_keyboard: TelegramKeyboardButton[][] }) {
  return telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: replyMarkup,
    disable_web_page_preview: true,
  });
}

async function answerCallbackQuery(callbackId: string) {
  return telegramApi("answerCallbackQuery", { callback_query_id: callbackId });
}

function welcomeText(firstName?: string) {
  const greeting = firstName ? `مرحبًا ${firstName}،` : "مرحبًا بك،";
  return [
    greeting,
    "أهلًا بك في HUMANITY ONE CONNECT.",
    "",
    "اختر الخدمة التي تريد الوصول إليها:",
    "يمكنك فتح الخدمة من الأزرار التالية، بينما تبقى البيانات الحساسة داخل المنصة الآمنة.",
  ].join("\n");
}

async function handleCommand(chatId: number, text: string, firstName?: string) {
  if (text === "/start" || text.startsWith("/start ")) {
    await sendMessage(chatId, welcomeText(firstName), menuKeyboard());
    return;
  }

  if (text === "/help" || text === "/menu" || text === "القائمة") {
    await sendMessage(chatId, "هذه قائمة HUMANITY ONE CONNECT. اختر الخدمة المناسبة:", menuKeyboard());
    return;
  }

  await sendMessage(
    chatId,
    "لم أفهم الأمر بعد. استخدم /start لفتح الخدمات أو /help لعرض المساعدة.",
    helpKeyboard(),
  );
}

async function handleCallback(chatId: number, callback: TelegramCallbackQuery) {
  const data = callback.data || "";
  if (callback.id) await answerCallbackQuery(callback.id);

  if (data === "menu") {
    await sendMessage(chatId, "هذه قائمة HUMANITY ONE CONNECT:", menuKeyboard());
    return;
  }

  if (data === "support") {
    await sendMessage(
      chatId,
      [
        "للتواصل مع فريق الدعم:",
        "",
        "1. افتح مركز المراسلات من الرابط التالي.",
        "2. اكتب رسالتك بوضوح، وسيراجعها الفريق.",
        "",
        `${appUrl()}/mail`,
        "",
        "لا ترسل كلمات مرور أو مستندات حساسة داخل محادثة تيليجرام.",
      ].join("\n"),
      helpKeyboard(),
    );
    return;
  }

  if (data === "about") {
    await sendMessage(
      chatId,
      [
        "HUMANITY ONE منصة إنسانية تجمع:",
        "• طلبات المساعدة والدعم.",
        "• فرص العمل والتمكين.",
        "• المنظمات والشراكات.",
        "• المعرفة والمساعد الذكي.",
        "",
        "جميع قرارات الاعتماد والمراجعة تتم بشريًا من داخل المنصة.",
      ].join("\n"),
      helpKeyboard(),
    );
  }
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const receivedSecret = req.headers.get("x-telegram-bot-api-secret-token");

  if (!expectedSecret || !receivedSecret || receivedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  const message = update?.message;
  const callback = update?.callback_query;
  const chatId = message?.chat?.id || callback?.message?.chat?.id;

  if (!chatId) return NextResponse.json({ ok: true });

  try {
    if (callback) {
      await handleCallback(chatId, callback);
    } else if (message?.text?.trim()) {
      await handleCommand(chatId, message.text.trim(), message.from?.first_name);
    }
  } catch {
    // A Telegram delivery failure must not cause Telegram to retry the update indefinitely.
  }

  return NextResponse.json({ ok: true });
}
