import { createHmac, randomInt, timingSafeEqual } from "crypto";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";

function hashCode(userId: string, code: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET missing");
  return createHmac("sha256", secret).update(userId + ":" + code).digest("hex");
}
async function sendVerificationEmail(email: string, code: string) {
  const gmailUser = process.env.GMAIL_SMTP_USER;
  const gmailAppPassword = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, "");

  if (gmailUser && gmailAppPassword) {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: gmailUser, pass: gmailAppPassword },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    try {
      await transporter.sendMail({
        from: { name: "HUMANITY ONE", address: gmailUser },
        to: email,
        subject: "رمز تأكيد بريدك الإلكتروني - HUMANITY ONE",
        text: `رمز تأكيد بريدك الإلكتروني هو: ${code}. صالح لمدة 10 دقائق ويستخدم مرة واحدة فقط. لا تشاركه مع أي شخص.`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.9"><h2>تأكيد البريد الإلكتروني - HUMANITY ONE</h2><p>رمز التأكيد الخاص بك:</p><strong style="font-size:28px;letter-spacing:6px">${code}</strong><p>الرمز صالح لمدة 10 دقائق ويستخدم مرة واحدة فقط. لا تشاركه مع أي شخص.</p></div>`,
      });
      return true;
    } catch (error) {
      console.error("Gmail SMTP verification email failed:", error);
    } finally {
      transporter.close();
    }
  }

  // Resend remains available as a fallback if Gmail SMTP is not configured or fails.
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) return false;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "رمز تأكيد بريدك الإلكتروني - HUMANITY ONE",
      text: `رمز تأكيد بريدك الإلكتروني هو: ${code}. صالح لمدة 10 دقائق ويستخدم مرة واحدة فقط. لا تشاركه مع أي شخص.`,
      html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.9"><h2>تأكيد البريد الإلكتروني - HUMANITY ONE</h2><p>رمز التأكيد الخاص بك:</p><strong style="font-size:28px;letter-spacing:6px">${code}</strong><p>الرمز صالح لمدة 10 دقائق ويستخدم مرة واحدة فقط. لا تشاركه مع أي شخص.</p></div>`,
    }),
    cache: "no-store",
  });
  return response.ok;
}

export async function issueEmailVerificationCode(userId: string, email: string) {
  const gmailConfigured = Boolean(process.env.GMAIL_SMTP_USER && process.env.GMAIL_SMTP_APP_PASSWORD);
  const resendConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
  if (!process.env.JWT_SECRET || (!gmailConfigured && !resendConfigured)) return false;

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.emailVerificationCode.upsert({
    where: { userId },
    create: { userId, codeHash: hashCode(userId, code), expiresAt, attempts: 0 },
    update: { codeHash: hashCode(userId, code), expiresAt, attempts: 0, createdAt: new Date() },
  });

  try {
    const sent = await sendVerificationEmail(email, code);
    if (!sent) {
      await prisma.emailVerificationCode.deleteMany({ where: { userId } });
      return false;
    }
    return true;
  } catch (error) {
    console.error("Verification email delivery failed:", error);
    await prisma.emailVerificationCode.deleteMany({ where: { userId } });
    return false;
  }
}

export async function consumeEmailVerificationCode(userId: string, suppliedCode: string) {
  if (!process.env.JWT_SECRET || !/^\d{6}$/.test(suppliedCode)) return false;
  const now = new Date();
  const record = await prisma.emailVerificationCode.findUnique({ where: { userId } });
  if (!record || record.expiresAt <= now || record.attempts >= 5) return false;

  const expectedHash = hashCode(userId, suppliedCode);
  const actual = Buffer.from(expectedHash);
  const stored = Buffer.from(record.codeHash);
  const valid = actual.length === stored.length && timingSafeEqual(actual, stored);

  if (!valid) {
    await prisma.emailVerificationCode.updateMany({
      where: { userId, codeHash: record.codeHash, expiresAt: { gt: now }, attempts: { lt: 5 } },
      data: { attempts: { increment: 1 } },
    });
    return false;
  }

  return prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerificationCode.deleteMany({
      where: { userId, codeHash: expectedHash, expiresAt: { gt: now }, attempts: { lt: 5 } },
    });
    if (consumed.count !== 1) return false;
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } });
    return true;
  });
}
