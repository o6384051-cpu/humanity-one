import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = async (path) => readFile(resolve(process.cwd(), path), "utf8");

test("beneficiary login keeps both network and account-level throttles", async () => {
  const code = await source("src/app/api/beneficiary/auth/login/route.ts");
  assert.match(code, /beneficiary-login-network["'],\s*30,\s*900000/);
  assert.match(code, /beneficiary-login-account["'],\s*8,\s*900000/);
  assert.match(code, /parsed\.data\.email\.toLowerCase\(\)/);
});

test("password reset stores only a token digest and consumes a live token once", async () => {
  const request = await source("src/app/api/beneficiary/auth/password-reset/request/route.ts");
  const confirm = await source("src/app/api/beneficiary/auth/password-reset/confirm/route.ts");
  assert.match(request, /createHash\(["']sha256["']\)/);
  assert.match(request, /randomBytes\(32\)/);
  assert.match(request, /30 \* 60 \* 1000/);
  assert.doesNotMatch(request, /passwordResetTokenHash:\s*token\s*[,}]/);
  assert.match(confirm, /passwordResetExpiresAt:\s*\{\s*gt:\s*new Date\(\)/);
  assert.match(confirm, /updateMany\(/);
  assert.match(confirm, /passwordResetTokenHash:\s*null/);
  assert.match(confirm, /role:\s*["']USER["']/);
});

test("beneficiary request reads and file access are owner-scoped", async () => {
  const requests = await source("src/app/api/beneficiary/requests/route.ts");
  const upload = await source("src/app/api/beneficiary/files/route.ts");
  const download = await source("src/app/api/beneficiary/files/[id]/route.ts");
  assert.match(requests, /where:\s*\{\s*userId:\s*user\.id\s*\}/);
  assert.match(upload, /where:\s*\{\s*id:\s*requestId,\s*userId:\s*user\.id\s*\}/);
  assert.match(download, /where:\s*\{\s*id:\s*context\.params\.id,\s*userId:\s*user\.id\s*\}/);
  assert.match(download, /Cache-Control["']:\s*["']private, no-store/);
});

test("beneficiary profile and notifications are scoped to the active account", async () => {
  const profile = await source("src/app/api/beneficiary/profile/route.ts");
  const notifications = await source("src/app/api/beneficiary/notifications/route.ts");
  assert.match(profile, /where:\s*\{userId:u\.id\}/);
  assert.match(profile, /upsert\(\{where:\{userId:u\.id\}/);
  assert.match(notifications, /where:\s*\{ userId: user\.id \}/);
  assert.match(notifications, /id: parsed\.data\.id!, userId: user\.id/);
});

test("admin sessions re-check the current database role and privileged user changes require founder", async () => {
  const auth = await source("src/lib/admin-auth.ts");
  const users = await source("src/app/api/admin/users/route.ts");
  assert.match(auth, /user\.role !== payload\.role/);
  assert.match(users, /actor\.role !== ["']SUPER_ADMIN["']/);
  assert.match(users, /target\.role === ["']SUPER_ADMIN["']/);
});


test("beneficiary sessions are revalidated against the database and restricted to USER", async () => {
  const auth = await source("src/lib/beneficiary-auth.ts");
  assert.match(auth, /jwt\.verify\(token,secret\)/);
  assert.match(auth, /prisma\.user\.findUnique/);
  assert.match(auth, /user\.role!==\"USER\"/);
  assert.match(auth, /expiresIn:\"14d\"/);
});

test("rate limiting fails closed and stores keyed digests rather than raw identifiers", async () => {
  const limiter = await source("src/lib/rate-limit.ts");
  assert.match(limiter, /createHmac\(\"sha256\", secret\)/);
  assert.match(limiter, /return \{ allowed: false, retryAfter: 60, unavailable: true \}/);
  assert.match(limiter, /Fail closed/);
  assert.match(limiter, /ON CONFLICT \(\"key\"\) DO UPDATE/);
});

test("admin beneficiary endpoints require a freshly validated admin session", async () => {
  const routes = [
    "src/app/api/admin/assistance/route.ts",
    "src/app/api/admin/beneficiaries/route.ts",
    "src/app/api/admin/overview/route.ts",
    "src/app/api/admin/assistance/files/[id]/route.ts",
  ];
  for (const path of routes) {
    const code = await source(path);
    assert.match(code, /getAdminSession\(\)/, path);
    assert.match(code, /!admin|!actor/, path);
    assert.match(code, /403/, path);
  }
});

test("admin assistance and beneficiary listings do not cache sensitive responses", async () => {
  const assistance = await source("src/app/api/admin/assistance/route.ts");
  const beneficiaries = await source("src/app/api/admin/beneficiaries/route.ts");
  const overview = await source("src/app/api/admin/overview/route.ts");
  assert.match(assistance, /Cache-Control.*no-store, private/);
  assert.match(beneficiaries, /Cache-Control.*no-store, private/);
  assert.match(overview, /Cache-Control.*no-store, private/);
  assert.doesNotMatch(beneficiaries, /passwordHash/);
  assert.doesNotMatch(assistance, /passwordHash/);
});

test("founder bootstrap is rate-limited, compares its secret in constant time, and refuses repeat setup", async () => {
  const bootstrap = await source("src/app/api/admin/bootstrap/route.ts");
  assert.match(bootstrap, /rateLimit\(req, \"founder-bootstrap\", 5/);
  assert.match(bootstrap, /timingSafeEqual\(/);
  assert.match(bootstrap, /findFirst\(\{ where: \{ role: \"SUPER_ADMIN\" \}/);
  assert.match(bootstrap, /status: 409/);
  assert.match(bootstrap, /password\.length < 12/);
});

test("admin file downloads require an admin session and prevent browser caching and MIME sniffing", async () => {
  const route = await source("src/app/api/admin/assistance/files/[id]/route.ts");
  assert.match(route, /getAdminSession\(\)/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.match(route, /X-Content-Type-Options.*nosniff/);
});


test("public mail intake validates bounded fields and applies an hourly rate limit", async () => {
  const route = await source("src/app/api/mail/route.ts");
  assert.ok(route.includes('rateLimit(req, "mail-contact", 5, 60 * 60 * 1000)'));
  assert.ok(route.includes("senderName: z.string().trim().min(2).max(100)"));
  assert.ok(route.includes("body: z.string().trim().min(10).max(5000)"));
  assert.ok(route.includes("senderUserId: user?.id ?? null"));
  assert.ok(route.includes('"Cache-Control": "no-store"'));
});

test("every internal mail administration operation requires an admin session", async () => {
  const route = await source("src/app/api/admin/mail/route.ts");
  const checks = route.split("const admin = await getAdminSession();").length - 1;
  assert.equal(checks, 3);
  const permissionChecks = route.match(/hasAdminPermission\(admin,\s*["']MANAGE_MAIL["']\)/g) || [];
  assert.equal(permissionChecks.length, 3, "GET, POST, and PATCH must each require MANAGE_MAIL");
  assert.match(route, /if \(!admin \|\| !hasAdminPermission\(admin, ["']MANAGE_MAIL["']\)\)/);
  assert.ok(route.includes("if (!parent || parent.parentId)"));
  assert.ok(route.includes("parentId: null"));
  assert.ok(route.includes('"Cache-Control": "no-store, private"'));
});

test("task and initiative drafts are preserved when local storage is unreadable", async () => {
  const tasks = await source("src/app/tasks/page.tsx");
  const initiatives = await source("src/app/projects/page.tsx");

  for (const [name, code, filename] of [
    ["tasks", tasks, "humanity-one-tasks-recovery.json"],
    ["initiatives", initiatives, "humanity-one-initiatives-recovery.json"],
  ]) {
    assert.ok(code.includes("const saved = localStorage.getItem(STORAGE_KEY)"), name);
    assert.ok(code.includes("setRecoveryData(saved)"), name);
    assert.ok(code.includes("if (!ready || storageIssue) return"), name);
    assert.ok(code.includes(filename), name);
    assert.ok(code.includes("window.setTimeout(() => URL.revokeObjectURL(url), 1000)"), name);
  }
});

test("Gemini endpoint never falls back to an OpenAI key", async () => {
  const route = await source("src/app/api/ai/chat/route.ts");
  assert.match(route, /const key = isGeminiOpenAIEndpoint\s*\?\s*process\.env\.AI_API_KEY/);
  assert.match(route, /process\.env\.AI_API_KEY\s*\|\|\s*process\.env\.OPENAI_API_KEY/);
  assert.match(route, /خدمة Gemini غير مهيأة/);
});

test("radar source URLs accept only HTTP and HTTPS and reject escaped newline syntax regressions", async () => {
  const route = await source("src/app/api/radar/records/route.ts");
  assert.match(route, /protocol === ["']https:|protocol === ["']http:/);
  assert.match(route, /sourceUrl: z\.string\(\)\.url\(\)/);
  assert.doesNotMatch(route, new RegExp(String.raw`\\n\s+try \\{`));
});

test("assistance can be approved directly by every authorized administration role", async () => {
  const route = await source("src/app/api/admin/assistance/route.ts");
  const permissionChecks = route.match(/hasAdminPermission\(admin, ["']MANAGE_ASSISTANCE["']\)/g) || [];
  assert.equal(permissionChecks.length, 2, "GET and PATCH must require MANAGE_ASSISTANCE");
  assert.match(route, /z\.enum\(\["IN_REVIEW",\s*"APPROVED",\s*"REJECTED",\s*"CLOSED"\]\)/);
  assert.doesNotMatch(route, /status !== ["']IN_REVIEW["']/);
});


test("desktop navigation shows every destination while mobile keeps the expandable services control", async () => {
  const page = await source("src/app/page.tsx");
  const styles = await source("src/app/globals.css");
  const destinations = [
    "/", "/ai-core", "/radar", "/beneficiary", "/opportunities", "/agents",
    "/memory", "/admin", "/mail", "/verified-sources", "/organizations",
    "/fees", "/jobs", "/personal-plan", "/resume", "/small-business",
    "/projects", "/tasks", "/knowledge", "/analytics",
  ];
  for (const href of destinations) {
    assert.ok(page.includes('href="' + href + '"'), "missing navigation destination: " + href);
  }
  assert.match(page, /className="ho-nav-group-toggle"/);
  assert.match(page, /aria-expanded={servicesOpen}/);
  assert.match(page, /<div className={`ho-nav-sub\$\{servicesOpen \? " is-open" : ""\}`}/);
  assert.match(page, /setServicesOpen\(\(open\) => !open\)/);
  assert.match(page, /closest\("a"\)/);
  assert.match(styles, /\.ho-nav-sub \{ display: none; \}/);
  assert.match(styles, /\.ho-nav-sub\.is-open \{ display: grid; \}/);
  assert.match(styles, /\.ho-sidebar\{overflow-y:auto/);
  assert.match(styles, /@media\(max-height:760px\)/);
});


test("beneficiary uploads enforce a 4 MiB limit and verify PDF, PNG, and JPEG byte signatures", async () => {
  const upload = await source("src/app/api/beneficiary/files/route.ts");
  assert.ok(upload.includes("const MAX_BYTES = 4 * 1024 * 1024"));
  assert.ok(upload.includes("file.size < 1 || file.size > MAX_BYTES"));
  assert.ok(upload.includes('bytes.subarray(0, 5).toString("ascii") === "%PDF-"'));
  assert.ok(upload.includes("Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])"));
  assert.ok(upload.includes("bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff"));
  assert.ok(upload.includes("ContentLength: bytes.length"));
  assert.ok(upload.includes("ContentType: mimeType"));
  assert.doesNotMatch(upload, /file\.type/);
  assert.doesNotMatch(upload, /ACL\s*:\s*["']public-read/);
});

test("beneficiary file storage is server-configured and downloads remain private and role-scoped", async () => {
  const storage = await source("src/lib/beneficiary-file-storage.ts");
  const download = await source("src/app/api/beneficiary/files/[id]/route.ts");
  const adminDownload = await source("src/app/api/admin/assistance/files/[id]/route.ts");
  for (const key of ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_ENDPOINT_URL_S3", "AWS_REGION", "BENEFICIARY_FILES_BUCKET"]) {
    assert.ok(storage.includes(key), "missing storage configuration guard: " + key);
  }
  assert.ok(storage.includes("if (missing.length) throw new Error"));
  assert.ok(storage.includes("credentials: {"));
  assert.ok(download.includes("where: { id: context.params.id, userId: user.id }"));
  assert.ok(download.includes('"Cache-Control": "private, no-store, max-age=0"'));
  assert.ok(download.includes('"X-Content-Type-Options": "nosniff"'));
  assert.ok(download.includes("Content-Disposition"));
  assert.ok(adminDownload.includes('hasAdminPermission(admin, "MANAGE_ASSISTANCE")'));
  assert.ok(adminDownload.includes('if (!admin || !hasAdminPermission(admin, "MANAGE_ASSISTANCE"))'));
  assert.ok(adminDownload.includes('"Cache-Control": "private, no-store, max-age=0"'));
});


test("organization conversations and messages are restricted to their two participating organizations", async () => {
  const route = await source("src/app/api/organization/messages/route.ts");
  assert.ok(route.includes("OR: [{ organizationAId: organization.id }, { organizationBId: organization.id }]"));
  assert.ok(route.includes("where: { id: conversationId, OR: [{ organizationAId: organization.id }, { organizationBId: organization.id }] }"));
  assert.ok(route.includes("senderOrganizationId: organization.id"));
  assert.ok(route.includes('where: { id: recipientId, status: "ACTIVE", passwordHash: { not: null } }'));
  assert.ok(route.includes("if (!recipient || recipient.id === organization.id)"));
  assert.ok(route.includes('"Cache-Control": "no-store, private"'));
});

test("radar records expose organization coordinates only to central admins and enforce verified sharing ownership", async () => {
  const records = await source("src/app/api/radar/records/route.ts");
  const sharing = await source("src/app/api/radar/records/[id]/share/route.ts");
  assert.ok(records.includes("latitude: isCentralAdmin, longitude: isCentralAdmin"));
  assert.ok(records.includes('{ verificationStatus: "VERIFIED", sharingMode: "NETWORK" }'));
  assert.ok(records.includes('shares: { some: { organizationId: organization!.id, permission: "VIEW" } }'));
  assert.ok(sharing.includes('if (sharingMode === "NETWORK" && !isAdmin)'));
  assert.ok(sharing.includes("record.organizationId !== organization!.id"));
  assert.ok(sharing.includes('record.verificationStatus !== "VERIFIED"'));
  assert.ok(sharing.includes('permission: "VIEW"'));
});


test("organization member administration is tenant-scoped, permission-gated, and never returns password hashes", async () => {
  const route = await source("src/app/api/organization/members/route.ts");
  const auth = await source("src/lib/organization-auth.ts");
  const sessionChecks = route.split("const session = await getOrganizationSession();").length - 1;
  assert.equal(sessionChecks, 3, "GET, POST, and DELETE must each validate the organization session");
  const permissionChecks = route.match(/session\.actorType !== "OWNER" && !session\.permissions\.includes\("MANAGE_MEMBERS"\)/g) || [];
  assert.equal(permissionChecks.length, 3, "all member management operations require owner or delegated permission");
  assert.ok(route.includes("where: { organizationId: session.organizationId }"));
  assert.ok(route.includes("organizationId: session.organizationId"));
  assert.ok(route.includes("permissions.filter((p: unknown) => [\"VIEW_DATA\", \"MANAGE_MEMBERS\", \"MANAGE_RECORDS\"].includes(String(p))"));
  assert.ok(route.includes("bcrypt.hash(password, 12)"));
  assert.doesNotMatch(route, /passwordHash:\s*true/);
  assert.ok(auth.includes('payload.type === "organization-member"'));
  assert.ok(auth.includes("member.organizationId !== payload.sub"));
  assert.ok(auth.includes('member.status !== "ACTIVE" || member.organization.status !== "ACTIVE"'));
});

test("beneficiary notification reads and mark-read operations are owner-scoped and non-cacheable", async () => {
  const route = await source("src/app/api/beneficiary/notifications/route.ts");
  assert.ok(route.includes("where: { userId: user.id }"));
  assert.ok(route.includes("where: { userId: user.id, readAt: null }"));
  assert.ok(route.includes("id: parsed.data.id!, userId: user.id"));
  assert.ok(route.includes('Cache-Control": "no-store, private'));
});

test("radar verification requires central admin, a source, and an audit event", async () => {
  const route = await source("src/app/api/radar/records/[id]/verify/route.ts");
  assert.ok(route.includes('["SUPER_ADMIN", "ADMIN"].includes(admin.role)'));
  assert.ok(route.includes("!existing.sourceName.trim()"));
  assert.ok(route.includes("prisma.radarAuditEvent.create"));
  assert.ok(route.includes('verificationStatus === "REJECTED" ? { sharingMode: "PRIVATE" }'));
  assert.ok(route.includes('verificationStatus === "VERIFIED" ? now : null'));
});

test("public jobs omit employer contacts and applications require an approved unexpired listing", async () => {
  const listing = await source("src/app/api/jobs/route.ts");
  const publicGet = listing.split("export async function GET() {")[1]?.split("export async function POST")[0] || "";
  const apply = await source("src/app/api/jobs/apply/route.ts");
  assert.ok(publicGet.includes('status: "APPROVED"'));
  assert.doesNotMatch(publicGet, /contactPhone|contactEmail|employerAccessHash/);
  assert.ok(apply.includes('status: "APPROVED"'));
  assert.ok(apply.includes("expiresAt: { gt: new Date() }"));
  assert.doesNotMatch(apply, /employerAccessHash|contactPhone|contactEmail/);
});

test("job moderation requires a validated admin role and only transitions pending listings", async () => {
  const route = await source("src/app/api/jobs/moderate/route.ts");
  const adminChecks = route.match(/getAdminSession\(\)/g) || [];
  assert.equal(adminChecks.length, 2, "GET and POST both validate the admin session");
  assert.ok(route.includes('["SUPER_ADMIN", "ADMIN", "MODERATOR"].includes(actor.role)'));
  assert.ok(route.includes('where: { id: body.id, status: "PENDING" }'));
  assert.ok(route.includes('["APPROVED", "REJECTED"].includes(body.status)'));
});


test("full backups use private staging, strong encryption, archive verification, and checksums", async () => {
  const script = await source("scripts/backup/humanity-one-full-backup.sh");
  assert.ok(script.includes("umask 077"));
  assert.ok(script.includes("pg_dump --dbname=\"service=humanity_one_backup\" --format=custom"));
  assert.ok(script.includes("pg_restore --list"));
  assert.ok(script.includes("openssl enc -aes-256-cbc -salt -pbkdf2 -iter 600000 -md sha256"));
  assert.ok(script.includes("PASS1_LEN < 20"));
  assert.ok(script.includes("tar -tzf"));
  assert.ok(script.includes("sha256sum -c checksums.txt"));
  assert.ok(script.includes("unset PASS1 PASS2 DB_URL"));
  assert.ok(script.includes("Vercel Secret-type values are not exportable"));
});

test("restore helper only accepts an empty disposable database and never creates or drops it", async () => {
  const script = await source("scripts/backup/verify-restore-to-disposable-db.sh");
  assert.ok(script.includes("RESTORE-TO-DISPOSABLE-DB"));
  assert.ok(script.includes('for word in ("test", "restore", "sandbox", "recovery", "staging")'));
  assert.ok(script.includes("Refusing restore: target database is not empty"));
  assert.ok(script.includes("pg_restore --exit-on-error"));
  assert.doesNotMatch(script, /createdb|dropdb|DROP DATABASE|CREATE DATABASE/);
  assert.ok(script.includes("The disposable database was left intact"));
});
