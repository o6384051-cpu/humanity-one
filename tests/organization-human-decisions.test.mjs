import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = async (path) => readFile(resolve(process.cwd(), path), "utf8");

test("organization decisions are human-controlled by the founder or authorized supervisor", async () => {
  const route = await source("src/app/api/admin/organizations/route.ts");
  const page = await source("src/app/admin/organizations/page.tsx");
  assert.match(route, /\["SUPER_ADMIN",\s*"MODERATOR"\]\.includes\(admin\.role\)/);
  assert.match(route, /decisionNote: z\.string\(\)\.trim\(\)\.max\(1200\)/);
  assert.match(route, /صاحب القرار/);
  assert.match(route, /الدور:/);
  assert.match(route, /التاريخ:/);
  assert.doesNotMatch(route, /approvalSchema|legalIdentityVerified|officialChannelsVerified|writtenConsentVerified/);
  assert.doesNotMatch(page, /قائمة التحقق قبل الاعتماد النهائي|legalIdentityVerified|officialChannelsVerified|writtenConsentVerified/);
  assert.match(page, /const canDecide = actorRole === "SUPER_ADMIN" \|\| actorRole === "MODERATOR"/);
});
