import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  organizationName: z.string().trim().min(3).max(160),
  contactName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  country: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80).optional().or(z.literal("")),
  category: z.enum(["الإغاثة والمساندة الإنسانية", "التعليم والتدريب", "العمل والتمكين الاقتصادي", "الصحة والتعافي المجتمعي"]),
  website: z.string().trim().max(300).optional().or(z.literal("")),
  areas: z.string().trim().min(5).max(500).optional().or(z.literal("")),
  description: z.string().trim().min(5).max(2500),
  consent: z.literal(true),
});

export async function POST(req: NextRequest) {
  const limit = await rateLimit(req, "organization-application", 5, 86400000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfter, Boolean(limit.unavailable));

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "راجع البيانات المطلوبة وتأكد من الموافقة على معالجة بيانات التواصل." }, { status: 400 });

  const data = parsed.data;
  const body = [
    "طلب انضمام جهة أو فريق إلى HUMANITY ONE",
    "",
    "اسم الجهة أو الفريق: " + data.organizationName,
    "مسؤول التواصل: " + data.contactName,
    "بريد التواصل: " + data.email,
    "البلد: " + data.country,
    "المدينة: " + (data.city || "لم تُذكر"),
    "المجال: " + data.category,
    "الموقع: " + (data.website || "لم يُذكر"),
    "مجالات العمل: " + (data.areas || "يمكن توضيحها لاحقًا"),
    "",
    "نبذة ونطاق الخدمات:",
    data.description,
    "",
    "الموافقة: وافق مقدم الطلب على استخدام بيانات التواصل لمراجعة الطلب.",
  ].join("\n");

  try {
    const application = await prisma.mailMessage.create({
      data: {
        senderName: data.organizationName,
        senderEmail: data.email.toLowerCase(),
        department: "partners",
        subject: "طلب انضمام منظمة: " + data.organizationName,
        body,
        status: "NEW",
        direction: "INBOUND",
      },
      select: { id: true, createdAt: true, status: true },
    });

    // Notify Telegram only after the database has safely stored the application.
    // A Telegram outage must never make a valid application fail.
    const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
    const telegramChatId = process.env.TELEGRAM_CHAT_ID;
    if (telegramToken && telegramChatId) {
      const notification = [
        "طلب انضمام منظمة جديد - HUMANITY ONE",
        "رقم الطلب: " + application.id,
        "اسم المنظمة: " + data.organizationName,
        "البلد والمدينة: " + data.country + " - " + (data.city || "لم تُذكر"),
        "المجال: " + data.category,
        "",
        "يرجى الاطلاع على طلب الانضمام والتواصل مع الجهة:",
        "https://humanity-one-wc35.vercel.app/admin/organizations",
        "",
        "تنبيه: هذا إشعار باستلام الطلب فقط، وليس موافقة أو اعتمادًا.",
      ].join("\\n");

      try {
        await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: telegramChatId, text: notification }),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        // Keep the stored application successful even if Telegram is unavailable.
      }
    }

    return NextResponse.json({
      application,
      message: "وصلنا طلب انضمامكم. شكرًا لرغبتكم في مساعدة الناس معنا؛ سيتواصل معكم فريق HUMANITY ONE للتعارف والتنسيق.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الطلب حاليًا. حاول مرة أخرى لاحقًا أو تواصل عبر humanityone.contact@gmail.com." }, { status: 503 });
  }
}
