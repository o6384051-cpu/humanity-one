import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  token: z.string().length(64),
  password: z.string().min(12).max(200),
});

export async function POST(req: NextRequest) {
  const limit = await rateLimit(req, "organization-member-invite-accept", 20, 15 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfter, limit.unavailable);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "رابط الدعوة غير صالح أو كلمة المرور قصيرة. استخدم 12 حرفًا على الأقل." }, { status: 400 });

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const now = new Date();
  const invitation = await prisma.organizationMemberInvitation.findUnique({
    where: { tokenHash },
    include: { organization: { select: { id: true, name: true, status: true } } },
  });
  if (!invitation || invitation.acceptedAt || invitation.expiresAt <= now || invitation.organization.status !== "ACTIVE") {
    return NextResponse.json({ error: "انتهت صلاحية الدعوة أو سبق استخدامها أو لم تعد المنظمة نشطة." }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  try {
    const member = await prisma.$transaction(async (tx) => {
      const current = await tx.organizationMemberInvitation.findUnique({ where: { id: invitation.id } });
      if (!current || current.acceptedAt || current.expiresAt <= new Date() || current.tokenHash !== tokenHash) {
        throw new Error("INVITATION_ALREADY_USED");
      }
      const [organizationEmail, user, memberEmail] = await Promise.all([
        tx.organization.findUnique({ where: { email: invitation.email }, select: { id: true } }),
        tx.user.findUnique({ where: { email: invitation.email }, select: { id: true } }),
        tx.organizationMember.findUnique({ where: { email: invitation.email }, select: { id: true } }),
      ]);
      if (organizationEmail || user || memberEmail) throw new Error("EMAIL_ALREADY_USED");

      const created = await tx.organizationMember.create({
        data: {
          organizationId: invitation.organizationId,
          email: invitation.email,
          name: invitation.name,
          passwordHash,
          role: "SUPERVISOR",
          permissions: ["VIEW_DATA"],
          status: "ACTIVE",
        },
        select: { id: true, name: true, email: true, role: true },
      });
      await tx.organizationMemberInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
      return created;
    });
    return NextResponse.json({
      ok: true,
      member,
      organization: invitation.organization.name,
      message: "تم قبول الدعوة وإنشاء حساب ممثل المنظمة. يمكنك الآن تسجيل الدخول.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "INVITATION_ALREADY_USED") {
      return NextResponse.json({ error: "تم استخدام هذه الدعوة بالفعل أو انتهت صلاحيتها." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "EMAIL_ALREADY_USED") {
      return NextResponse.json({ error: "هذا البريد مرتبط بحساب آخر بالفعل. تواصل مع منظمتك لإرسال دعوة إلى بريد مختلف." }, { status: 409 });
    }
    const e = error as { code?: string };
    if (e?.code === "P2002") return NextResponse.json({ error: "هذا البريد مرتبط بعضوية موجودة بالفعل." }, { status: 409 });
    return NextResponse.json({ error: "تعذر قبول الدعوة حاليًا. حاول مرة أخرى." }, { status: 503 });
  }
}
