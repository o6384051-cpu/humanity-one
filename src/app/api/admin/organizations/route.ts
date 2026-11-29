import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAdminSession, hasAdminPermission } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAdminSession();
  if (!admin || !hasAdminPermission(admin, "MANAGE_ORGANIZATIONS")) return NextResponse.json({ error: "غير مصرح. سجّل الدخول بحساب إداري مخوّل." }, { status: 403 });
  try {
    const applications = await prisma.mailMessage.findMany({
      where: { department: "partners", parentId: null },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, senderName: true, senderEmail: true, subject: true, body: true, status: true, createdAt: true, updatedAt: true },
    });
    return NextResponse.json({ applications, actorRole: admin.role }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل طلبات المنظمات." }, { status: 503 });
  }
}

const decisionSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["IN_REVIEW", "APPROVED", "REJECTED", "CLOSED"]),
  decisionNote: z.string().trim().max(1200).optional().default(""),
});

export async function PATCH(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin || !hasAdminPermission(admin, "MANAGE_ORGANIZATIONS")) return NextResponse.json({ error: "غير مصرح." }, { status: 403 });
  if (!["SUPER_ADMIN", "MODERATOR"].includes(admin.role)) return NextResponse.json({ error: "اتخاذ قرار قبول أو رفض الطلب من صلاحية المؤسس أو المشرف المخوّل فقط." }, { status: 403 });
  const parsed = decisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "بيانات القرار غير صالحة." }, { status: 400 });

  try {
    const application = await prisma.mailMessage.findFirst({
      where: { id: parsed.data.id, department: "partners", parentId: null },
      select: { id: true, body: true, status: true, senderName: true, senderEmail: true },
    });
    if (!application) return NextResponse.json({ error: "طلب المنظمة غير موجود." }, { status: 404 });

    let activationToken: string | null = null;
    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.status === "APPROVED") {
        if (!application.senderEmail) throw new Error("ORGANIZATION_EMAIL_REQUIRED");
        const existingByApplication = await tx.organization.findUnique({ where: { applicationId: application.id }, select: { id: true } });
        if (!existingByApplication) {
          const existingByEmail = await tx.organization.findUnique({ where: { email: application.senderEmail.toLowerCase() }, select: { id: true } });
          if (existingByEmail) throw new Error("ORGANIZATION_EMAIL_ALREADY_USED");
          activationToken = randomBytes(32).toString("hex");
          await tx.organization.create({
            data: {
              applicationId: application.id,
              name: application.senderName,
              email: application.senderEmail.toLowerCase(),
              activationTokenHash: createHash("sha256").update(activationToken).digest("hex"),
              activationExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
              status: "ACTIVE",
            },
          });
        }
      }

      const roleLabel = admin.role === "SUPER_ADMIN" ? "المؤسس" : admin.role === "MODERATOR" ? "المشرف" : "المشرف الإداري";
      const audit = [
        "",
        "--- سجل القرار البشري في HUMANITY ONE ---",
        "القرار: " + parsed.data.status,
        "صاحب القرار: " + (admin.name || admin.email),
        "البريد: " + admin.email,
        "الدور: " + roleLabel + " (" + admin.role + ")",
        "التاريخ: " + new Date().toISOString(),
        "ملاحظة القرار: " + (parsed.data.decisionNote || "لا توجد"),
      ].join("\n");
      return tx.mailMessage.update({
        where: { id: application.id },
        data: { status: parsed.data.status, body: application.body + audit },
        select: { id: true, status: true, updatedAt: true },
      });
    });

    const baseUrl = process.env.HUMANITY_ONE_PUBLIC_URL || req.nextUrl.origin;
    const activationUrl = activationToken ? (baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl) + "/organization/activate?token=" + activationToken : null;
    return NextResponse.json({ ok: true, status: updated.status, updatedAt: updated.updatedAt, activationUrl }, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ORGANIZATION_EMAIL_REQUIRED") return NextResponse.json({ error: "لا يمكن قبول المنظمة دون بريد إلكتروني محفوظ في الطلب." }, { status: 400 });
    if (error instanceof Error && error.message === "ORGANIZATION_EMAIL_ALREADY_USED") return NextResponse.json({ error: "هذا البريد مرتبط بالفعل بحساب منظمة آخر. راجع السجل قبل القبول." }, { status: 409 });
    const e = error as { name?: string; code?: string };
    console.error("[admin-organizations] human decision failed", {
      name: e?.name || "UnknownError",
      code: e?.code || "UNKNOWN",
    });
    return NextResponse.json({ error: "تعذر حفظ القرار. أعد المحاولة، وإذا تكرر الخطأ راجع سجل النظام." }, { status: 503 });
  }
}
