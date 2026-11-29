CREATE TABLE IF NOT EXISTS "UserWorkspace" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "data" JSONB NOT NULL DEFAULT '{}',
  "language" TEXT NOT NULL DEFAULT 'ar',
  "theme" TEXT NOT NULL DEFAULT 'dark',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserWorkspace_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserWorkspace_userId_key" ON "UserWorkspace"("userId");

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'UserWorkspace_userId_fkey'
      AND conrelid = 'public."UserWorkspace"'::regclass
  ) THEN
    ALTER TABLE "UserWorkspace" ADD CONSTRAINT "UserWorkspace_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$migration$;
