import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/prisma";
import { getAdminSession, hasAdminPermission } from "@/lib/admin-auth";
import { beneficiaryBucket, beneficiaryS3 } from "@/lib/beneficiary-file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, context: { params: { id: string } }) {
  const admin = await getAdminSession();
  if (!admin || !hasAdminPermission(admin, "MANAGE_MAIL")) return NextResponse.json({ error: "غير مصرح." }, { status: 403 });
  try {
    const attachment = await prisma.mailAttachment.findUnique({ where: { id: context.params.id } });
    if (!attachment) return NextResponse.json({ error: "المرفق غير موجود." }, { status: 404 });
    const result = await beneficiaryS3().send(new GetObjectCommand({ Bucket: beneficiaryBucket(), Key: attachment.objectKey }));
    if (!result.Body) return NextResponse.json({ error: "تعذر قراءة المرفق." }, { status: 404 });
    return new NextResponse(Buffer.from(await result.Body.transformToByteArray()), {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(attachment.size),
        "Content-Disposition": `attachment; filename="${attachment.originalName.replace(/[^\w. -]/g, "_")}"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل المرفق." }, { status: 503 });
  }
}
