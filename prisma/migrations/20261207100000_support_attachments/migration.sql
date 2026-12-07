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
