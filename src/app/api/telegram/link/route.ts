import { NextResponse } from "next/server";
import { getBeneficiarySession } from "@/lib/beneficiary-auth";
import { createTelegramLink } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getBeneficiarySession();
  if (!user) return NextResponse.json({ error: "سجّل الدخول أولًا إلى حساب المستفيد." }, { status: 401 });

  try {
    const link = await createTelegramLink(user.id);
    return NextResponse.json(link, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({ error: "تعذر إنشاء رابط الربط الآن." }, { status: 503 });
  }
}
