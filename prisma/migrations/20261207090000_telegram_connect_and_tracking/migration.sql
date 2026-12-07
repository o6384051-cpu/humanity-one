ALTER TABLE "AssistanceRequest" ADD COLUMN "trackingCode" TEXT;
UPDATE "AssistanceRequest" SET "trackingCode" = 'HO-' || upper(substr(md5("id"), 1, 8)) WHERE "trackingCode" IS NULL;
ALTER TABLE "AssistanceRequest" ALTER COLUMN "trackingCode" SET NOT NULL;
CREATE UNIQUE INDEX "AssistanceRequest_trackingCode_key" ON "AssistanceRequest"("trackingCode");

ALTER TABLE "MailMessage" ADD COLUMN "trackingCode" TEXT;
CREATE UNIQUE INDEX "MailMessage_trackingCode_key" ON "MailMessage"("trackingCode");

CREATE TABLE "TelegramIdentity" (
  "id" TEXT NOT NULL,
  "telegramUserId" TEXT NOT NULL,
  "chatId" TEXT NOT NULL,
  "username" TEXT,
  "firstName" TEXT,
  "userId" TEXT NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'ar',
  "notifications" BOOLEAN NOT NULL DEFAULT true,
  "awaitingSupport" BOOLEAN NOT NULL DEFAULT false,
  "isBlocked" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TelegramIdentity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TelegramIdentity_telegramUserId_key" ON "TelegramIdentity"("telegramUserId");
CREATE UNIQUE INDEX "TelegramIdentity_userId_key" ON "TelegramIdentity"("userId");
CREATE INDEX "TelegramIdentity_chatId_isBlocked_idx" ON "TelegramIdentity"("chatId", "isBlocked");
ALTER TABLE "TelegramIdentity" ADD CONSTRAINT "TelegramIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TelegramLinkCode" (
  "id" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TelegramLinkCode_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TelegramLinkCode_codeHash_key" ON "TelegramLinkCode"("codeHash");
CREATE INDEX "TelegramLinkCode_userId_expiresAt_idx" ON "TelegramLinkCode"("userId", "expiresAt");
ALTER TABLE "TelegramLinkCode" ADD CONSTRAINT "TelegramLinkCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TelegramEvent" (
  "id" TEXT NOT NULL,
  "updateId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TelegramEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TelegramEvent_updateId_key" ON "TelegramEvent"("updateId");

CREATE TABLE "MailAttachment" (
  "id" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "telegramFileId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MailAttachment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MailAttachment_objectKey_key" ON "MailAttachment"("objectKey");
CREATE INDEX "MailAttachment_messageId_createdAt_idx" ON "MailAttachment"("messageId", "createdAt");
ALTER TABLE "MailAttachment" ADD CONSTRAINT "MailAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "MailMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
