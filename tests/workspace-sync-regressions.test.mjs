import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync("src/app/api/beneficiary/workspace/route.ts", "utf8");
const settings = readFileSync("src/app/settings/page.tsx", "utf8");
const portal = readFileSync("src/app/beneficiary/page.tsx", "utf8");
const schema = readFileSync("prisma/schema.prisma", "utf8");

test("workspace sync requires an authenticated beneficiary session", () => {
  assert.match(route, /getBeneficiarySession\(\)/);
  assert.match(route, /if \(!user\).*status: 401/s);
  assert.match(route, /where: \{ userId: user\.id \}/);
});

test("workspace sync validates bounded, allow-listed local data", () => {
  assert.match(route, /\.strict\(\)/);
  assert.match(route, /500_000/);
  assert.match(route, /1_000_000/);
  assert.match(route, /theme: z\.enum/);
});

test("workspace reads and writes are rate-limited per authenticated account", () => {
  assert.match(route, /rateLimit\(req,\s*"beneficiary-workspace-read",\s*60,\s*5 \* 60 \* 1000,\s*user\.id\)/);
  assert.match(route, /rateLimit\(req,\s*"beneficiary-workspace-write",\s*20,\s*10 \* 60 \* 1000,\s*user\.id\)/);
  assert.match(route, /rateLimitResponse\(limit\.retryAfter,\s*limit\.unavailable\)/);
});

test("workspace data is private and attached to one account", () => {
  assert.match(schema, /model UserWorkspace/);
  assert.match(schema, /userId\s+String\s+@unique/);
  assert.match(schema, /onDelete: Cascade/);
  assert.match(route, /Cache-Control.*no-store, private/);
});

test("restoring cloud data creates a local backup and requires confirmation", () => {
  assert.match(settings, /before-cloud-restore\.json/);
  assert.match(settings, /window\.confirm/);
  assert.match(settings, /استعادة النسخة السحابية/);
});

test("beneficiary notifications refresh periodically only for signed-in users", () => {
  assert.match(portal, /if\(!user\)return/);
  assert.match(portal, /setInterval\(\(\)=>\{void refreshNotifications\(\)\},30000\)/);
});

test("cookie-authenticated workspace writes reject cross-origin and origin-less requests", () => {
  assert.match(route, /function hasSameOrigin\(req: NextRequest\): boolean/);
  assert.match(route, /const expectedOrigin = req\.nextUrl\.origin/);
  assert.match(route, /req\.headers\.get\("origin"\)/);
  assert.match(route, /new URL\(origin\)\.origin === expectedOrigin/);
  assert.match(route, /req\.headers\.get\("referer"\)/);
  assert.match(route, /if \(!referer\) return false/);
  assert.match(route, /if \(!hasSameOrigin\(req\)\)[\s\S]*status: 403/);
});

test("workspace migration is idempotent for existing table, index, and foreign key", () => {
  const migration = readFileSync("prisma/migrations/20261117180000_user_workspace_sync/migration.sql", "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "UserWorkspace"/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS "UserWorkspace_userId_key"/);
  assert.match(migration, /DO \$migration\$[\s\S]*pg_constraint[\s\S]*conrelid = 'public\."UserWorkspace"'::regclass[\s\S]*ADD CONSTRAINT "UserWorkspace_userId_fkey"[\s\S]*\$migration\$/);
});
