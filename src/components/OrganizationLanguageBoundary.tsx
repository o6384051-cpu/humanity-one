"use client";

import React, { useMemo } from "react";
import { useLanguage, translateText } from "./LanguageProvider";

const ORGANIZATION_ENGLISH: Record<string, string> = {
  "دخول حساب المنظمة": "Organization sign in",
  "هذه المساحة مخصصة للمنظمات التي اعتمدها فريق HUMANITY ONE وفعّلت حسابها.": "This space is for organizations approved by HUMANITY ONE and with an activated account.",
  "البريد الرسمي": "Official email",
  "كلمة المرور": "Password",
  "جارٍ الدخول…": "Signing in…",
  "تسجيل الدخول": "Sign in",
  "العودة إلى الموقع": "Back to website",
  "تفعيل حساب المنظمة": "Activate organization account",
  "أنشئ كلمة مرور قوية للدخول إلى صندوق المراسلات الداخلي. يجب أن تكون 12 حرفًا على الأقل.": "Create a strong password to access the internal mailbox. It must be at least 12 characters.",
  "رابط التفعيل غير مكتمل. اطلب رابطًا جديدًا من إدارة HUMANITY ONE.": "The activation link is incomplete. Request a new link from HUMANITY ONE.",
  "كلمتا المرور غير متطابقتين.": "The passwords do not match.",
  "تعذر تفعيل الحساب.": "Could not activate the account.",
  "تم التفعيل.": "Account activated.",
  "تأكيد كلمة المرور": "Confirm password",
  "جارٍ التفعيل…": "Activating…",
  "تفعيل الحساب": "Activate account",
  "جارٍ التحميل…": "Loading…",
  "لوحة مشرف المنظمة المستقلة": "Independent Organization Supervisor Dashboard",
  "تعذر التحقق من الجلسة": "Could not verify the session",
  "صلاحياتك محصورة في منظمتك، ويحتفظ مؤسس HUMANITY ONE بحق الإشراف الأعلى وإلغاء أي عضوية.": "Your permissions are limited to your organization. The HUMANITY ONE founder retains higher-level oversight and may revoke any membership.",
  "مركز المراسلات والتعاون": "Cooperation & Messaging Center",
  "إدارة مشرفي المنظمة": "Manage Organization Supervisors",
  "إدارة سجلات الرادار": "Manage Radar Records",
  "تسجيل الخروج": "Sign out",
  "مساحة المنظمة": "Organization space",
  "يمكنك إدارة فريق منظمتك فقط. يحتفظ مؤسس HUMANITY ONE بسلطة الإشراف العليا وإزالة أي مشرف.": "You can manage only your organization's team. The HUMANITY ONE founder retains top-level oversight and can remove any supervisor.",
  "تعذر تحميل الفريق.": "Could not load the team.",
  "إزالة هذا المشرف من منظمتك؟": "Remove this supervisor from your organization?",
  "اسم المشرف": "Supervisor name",
  "البريد الإلكتروني": "Email address",
  "كلمة مرور مؤقتة (12 حرفًا على الأقل)": "Temporary password (at least 12 characters)",
  "جارٍ الحفظ…": "Saving…",
  "إضافة المشرف": "Add supervisor",
  "إضافة مشرف": "Add a supervisor",
  "فريق منظمتك": "Your organization team",
  "لا يوجد مشرفون مضافون بعد.": "No supervisors have been added yet.",
  "إزالة": "Remove",
  "مركز التعاون والمراسلات": "Cooperation & Messaging Center",
  "حساب المنظمة": "Organization account",
  "رسائل خاصة بين المنظمات المعتمدة والمفعّلة.": "Private messages between approved and activated organizations.",
  "＋ رسالة تعاون جديدة": "＋ New cooperation message",
  "المحادثات": "Conversations",
  "لا توجد محادثات بعد. ابدأ بالتواصل مع منظمة معتمدة.": "No conversations yet. Start communicating with an approved organization.",
  "بدء محادثة جديدة": "Start a new conversation",
  "اختر محادثة": "Select a conversation",
  "المنظمة المستقبلة": "Recipient organization",
  "اختر منظمة": "Choose an organization",
  "موضوع الرسالة": "Message subject",
  "مثال: فرصة تعاون في التعليم": "Example: Education cooperation opportunity",
  "نص الرسالة": "Message",
  "اكتب رسالتك أو مقترح التعاون...": "Write your message or cooperation proposal…",
  "جارٍ الإرسال…": "Sending…",
  "إرسال الرسالة": "Send message",
  "اختر محادثة أو ابدأ رسالة تعاون جديدة.": "Select a conversation or start a new cooperation message.",
  "تنبيه: المراسلات مخصصة للتعاون المؤسسي. لا ترسل بيانات المستفيدين الشخصية أو مستنداتهم الحساسة داخل الرسائل. لا يمكن لمنظمة الاطلاع على محادثات غيرها.": "Notice: Messaging is for institutional cooperation. Do not send beneficiaries' personal data or sensitive documents. An organization cannot view another organization's conversations.",
  "منظمة مشاركة": "Participating organization",
  "تعذر تحميل المراسلات.": "Could not load messages.",
  "تعذر إرسال الرسالة.": "Could not send the message.",
  "حدث خطأ.": "An error occurred.",
  "حدث خطأ غير متوقع.": "An unexpected error occurred."
};

function localize(node: React.ReactNode, language: "ar" | "en"): React.ReactNode {
  if (typeof node === "string") {
    if (language === "ar") return node;
    return ORGANIZATION_ENGLISH[node] ?? translateText(node, language);
  }
  if (Array.isArray(node)) return node.map((child) => localize(child, language));
  if (!React.isValidElement(node)) return node;
  const element = node as React.ReactElement<Record<string, unknown>>;
  const props: Record<string, unknown> = {};
  for (const key of ["placeholder", "title", "aria-label"]) {
    const value = element.props[key];
    if (typeof value === "string" && language === "en") {
      props[key] = ORGANIZATION_ENGLISH[value] ?? translateText(value, language);
    }
  }
  if ("children" in element.props) props.children = localize(element.props.children as React.ReactNode, language);
  if (element.type === "main") {
    props.dir = language === "ar" ? "rtl" : "ltr";
    props.lang = language;
  }
  return React.cloneElement(element, props);
}

export default function OrganizationLanguageBoundary({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  return <>{localize(children, language)}</>;
}
