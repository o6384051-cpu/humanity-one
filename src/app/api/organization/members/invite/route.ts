import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrganizationSession } from "@/lib/organization-auth";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
});

export async function POST(req: NextRequest) {
  const session = await getOrganizationSession();
  if (!session) return NextResponse.json({ error: "سجّل الدخول بحساب منظمتك أولًا." }, { status: 401 });
  if (session.actorType !== "OWNER" && !session.permissions.includes("MANAGE_MEMBERS")) {
    return NextResponse.json({ error: "اختيار ممثل المنظمة متاح لمسؤول المنظمة المخوّل فقط." }, { status: 403 });
  }

  const limit = await rateLimit(req, "organization-member-invite", 10, 60 * 60 * 1000, session.organizationId);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfter, limit.unavailable);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "أدخل اسم الممثل وبريده الإلكتروني بصورة صحيحة." }, { status: 400 });
  const email = parsed.data.email.toLowerCase();
  const organization = await prisma.organization.findUnique({
    where: { id: session.organizationId },
    select: { id: true, status: true },
  });
  if (!organization || organization.status !== "ACTIVE") return NextResponse.json({ error: "المنظمة غير نشطة حاليًا." }, { status: 403 });

  const [existingOrganization, existingUser, existingMember] = await Promise.all([
    prisma.organization.findUnique({ where: { email }, select: { id: true } }),
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.organizationMember.findUnique({ where: { email }, select: { id: true } }),
  ]);
  if (existingOrganization || existingUser || existingMember) {
    return NextResponse.json({ error: "هذا البريد مرتبط بحساب موجود بالفعل. استخدم بريدًا آخر." }, { status: 409 });
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const existingInvite = await prisma.organizationMemberInvitation.findFirst({
    where: { organizationId: session.organizationId, email, acceptedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  const invitation = existingInvite
    ? await prisma.organizationMemberInvitation.update({
        where: { id: existingInvite.id },
        data: { name: parsed.data.name, tokenHash, expiresAt },
        select: { id: true },
      })
    : await prisma.organizationMemberInvitation.create({
        data: { organizationId: session.organizationId, email, name: parsed.data.name, tokenHash, expiresAt },
        select: { id: true },
      });

  const base = process.env.HUMANITY_ONE_PUBLIC_URL || req.nextUrl.origin;
  const origin = base.endsWith("/") ? base.slice(0, -1) : base;
  return NextResponse.json({
    ok: true,
    invitation: { id: invitation.id, email, name: parsed.data.name, expiresAt },
    inviteUrl: origin + "/organization/invite?token=" + token,
    message: "تم تجهيز دعوة آمنة. أرسل الرابط إلى الشخص الذي اختارته منظمتك؛ الرابط صالح لمدة 7 أيام ويُستخدم مرة واحدة.",
  }, { status: 201, headers: { "Cache-Control": "no-store, private" } });
}
