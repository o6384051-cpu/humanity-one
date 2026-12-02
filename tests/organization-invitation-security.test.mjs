import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = async (path) => readFile(resolve(process.cwd(), path), "utf8");

test("organization invitation creation requires membership authority and per-organization throttling", async () => {
  const invite = await source("src/app/api/organization/members/invite/route.ts");
  assert.match(invite, /getOrganizationSession\(\)/);
  assert.match(invite, /session\.actorType !== "OWNER" && !session\.permissions\.includes\("MANAGE_MEMBERS"\)/);
  assert.match(invite, /rateLimit\(req, "organization-member-invite", 10, 60 \* 60 \* 1000, session\.organizationId\)/);
  assert.match(invite, /rateLimitResponse\(limit\.retryAfter, limit\.unavailable\)/);
  assert.match(invite, /randomBytes\(32\)/);
  assert.match(invite, /createHash\("sha256"\)/);
  assert.match(invite, /tokenHash, expiresAt/);
  assert.match(invite, /"Cache-Control": "no-store, private"/);
});

test("invitation acceptance is throttled, expires, is single-use, and grants least privilege", async () => {
  const accept = await source("src/app/api/organization/members/accept/route.ts");
  assert.match(accept, /rateLimit\(req, "organization-member-invite-accept", 20, 15 \* 60 \* 1000\)/);
  assert.match(accept, /token: z\.string\(\)\.length\(64\)/);
  assert.match(accept, /createHash\("sha256"\)/);
  assert.match(accept, /invitation\.acceptedAt/);
  assert.match(accept, /invitation\.expiresAt <= now/);
  assert.match(accept, /invitation\.organization\.status !== "ACTIVE"/);
  assert.match(accept, /role: "SUPERVISOR"/);
  assert.match(accept, /permissions: \["VIEW_DATA"\]/);
  assert.match(accept, /data: \{ acceptedAt: new Date\(\) \}/);
  assert.match(accept, /"Cache-Control": "no-store"/);
});

test("organization members and pending invitations remain scoped to the current organization", async () => {
  const route = await source("src/app/api/organization/members/route.ts");
  assert.match(route, /organizationId: session\.organizationId/);
  assert.match(route, /id: invitationId, organizationId: session\.organizationId, acceptedAt: null/);
  assert.match(route, /invitationRequired: true/);
  assert.match(route, /status: 410/);
});

test("invitation migration stores only a unique token hash and cascades with its organization", async () => {
  const migration = await source("prisma/migrations/20261129000000_organization_member_invitations/migration.sql");
  assert.match(migration, /"tokenHash" TEXT NOT NULL/);
  assert.match(migration, /CREATE UNIQUE INDEX .*\("tokenHash"\)/);
  assert.match(migration, /REFERENCES "Organization"\("id"\)/);
  assert.match(migration, /ON DELETE CASCADE ON UPDATE CASCADE/);
});
