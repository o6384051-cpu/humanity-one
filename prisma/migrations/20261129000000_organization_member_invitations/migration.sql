CREATE TABLE "OrganizationMemberInvitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrganizationMemberInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrganizationMemberInvitation_tokenHash_key" ON "OrganizationMemberInvitation"("tokenHash");
CREATE INDEX "OrganizationMemberInvitation_organizationId_acceptedAt_expiresAt_idx" ON "OrganizationMemberInvitation"("organizationId", "acceptedAt", "expiresAt");
CREATE INDEX "OrganizationMemberInvitation_email_idx" ON "OrganizationMemberInvitation"("email");

ALTER TABLE "OrganizationMemberInvitation"
ADD CONSTRAINT "OrganizationMemberInvitation_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
