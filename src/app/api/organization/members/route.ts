import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getOrganizationSession } from "@/lib/organization-auth";

export const runtime = "nodejs";
const founderOnly = async () => null;

export async function GET() {
  const session = await getOrganizationSession();
  if (!session) return NextResponse.json({ error: "سجّل الدخول أولًا." }, { status: 401 });
  if (session.actorType !== "OWNER" && !session.permissions.includes("MANAGE_MEMBERS")) return NextResponse.json({ error: "لا تملك صلاحية إدارة أعضاء المنظمة." }, { status: 403 });
  const [members, invitations] = await Promise.all([
    prisma.organizationMember.findMany({ where: { organizationId: session.organizationId }, select: { id: true, name: true, email: true, role: true, permissions: true, status: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
    prisma.organizationMemberInvitation.findMany({ where: { organizationId: session.organizationId, acceptedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, name: true, email: true, expiresAt: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return NextResponse.json({ members, invitations }, { headers: { "Cache-Control": "no-store, private" } });
}

export async function POST(_req: NextRequest) {
  return NextResponse.json({
    error: "لم يعد إنشاء حساب المشرف بكلمة مرور يحددها مسؤول المنظمة متاحًا. اختر ممثلك وأرسل له دعوة آمنة ليُنشئ كلمة مروره بنفسه.",
    invitationRequired: true,
  }, { status: 410 });
}

export async function DELETE(req: NextRequest) {
  const session = await getOrganizationSession();
  if (!session) return NextResponse.json({ error: "سجّل الدخول أولًا." }, { status: 401 });
  if (session.actorType !== "OWNER" && !session.permissions.includes("MANAGE_MEMBERS")) return NextResponse.json({ error: "لا تملك صلاحية إزالة الأعضاء." }, { status: 403 });
  const invitationId = req.nextUrl.searchParams.get("invitationId");
  if (invitationId) {
    const invitation = await prisma.organizationMemberInvitation.findFirst({ where: { id: invitationId, organizationId: session.organizationId, acceptedAt: null }, select: { id: true } });
    if (!invitation) return NextResponse.json({ error: "الدعوة غير موجودة أو تم قبولها بالفعل." }, { status: 404 });
    await prisma.organizationMemberInvitation.delete({ where: { id: invitation.id } });
    return NextResponse.json({ ok: true, cancelledInvitation: true });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "معرّف العضو أو الدعوة مطلوب." }, { status: 400 });
  const member = await prisma.organizationMember.findFirst({ where: { id, organizationId: session.organizationId }, select: { id: true, role: true } });
  if (!member) return NextResponse.json({ error: "العضو غير موجود في منظمتك." }, { status: 404 });
  await prisma.organizationMember.delete({ where: { id: member.id } });
  return NextResponse.json({ ok: true });
}
