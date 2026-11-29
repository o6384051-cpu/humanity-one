"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function OrganizationInvitePage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get("token") || ""); }, []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) { setError("كلمتا المرور غير متطابقتين."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/organization/members/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر قبول الدعوة.");
      setSuccess("مرحبًا بك ممثلًا عن " + data.organization + ". أصبح حسابك جاهزًا.");
      setPassword("");
      setConfirm("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ.");
    } finally { setBusy(false); }
  }

  return <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "#07131d", color: "#e8f2f5", fontFamily: "Cairo,system-ui,sans-serif" }}>
    <form onSubmit={submit} style={{ width: "min(100%,460px)", display: "grid", gap: 14, padding: 24, background: "#0d202b", border: "1px solid #29414d", borderRadius: 16 }}>
      <a href="/" style={{ color: "#83d9ce" }}>HUMANITY ONE</a>
      <h1 style={{ margin: 0, fontSize: 25 }}>قبول دعوة تمثيل المنظمة</h1>
      <p style={{ margin: 0, color: "#a9bec7", lineHeight: 1.8 }}>اختارتك المنظمة لتمثيلها. أنشئ كلمة مرور لحسابك لإكمال الانضمام.</p>
      {!token && <p role="alert" style={{ color: "#ffaaaa" }}>رابط الدعوة غير مكتمل.</p>}
      {error && <p role="alert" style={{ color: "#ffaaaa" }}>{error}</p>}
      {success ? <><p role="status" style={{ color: "#83d9ce" }}>{success}</p><button type="button" onClick={() => router.replace("/organization/login")} style={button}>الانتقال إلى تسجيل الدخول</button></> :
      <><label style={{ display: "grid", gap: 6 }}>كلمة المرور<input required type="password" minLength={12} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} style={field} /></label>
      <label style={{ display: "grid", gap: 6 }}>تأكيد كلمة المرور<input required type="password" minLength={12} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} style={field} /></label>
      <button disabled={busy || token.length !== 64} style={button}>{busy ? "جارٍ تأكيد الدعوة…" : "قبول الدعوة وإنشاء الحساب"}</button></>}
    </form>
  </main>;
}
const field: React.CSSProperties = { width: "100%", padding: 12, borderRadius: 9, border: "1px solid #38515c", background: "#071923", color: "#f0f7f8" };
const button: React.CSSProperties = { padding: 12, border: 0, borderRadius: 9, background: "#17685f", color: "white", fontWeight: 700, cursor: "pointer" };
