-- AlterTable
ALTER TABLE "IncomingMessage" ADD COLUMN "inReplyTo" TEXT;
ALTER TABLE "IncomingMessage" ADD COLUMN "referencesHeader" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Contact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyName" TEXT NOT NULL,
    "hrEmail" TEXT NOT NULL,
    "hrEmailNormalized" TEXT NOT NULL,
    "hrName" TEXT,
    "notes" TEXT,
    "applicationStatus" TEXT NOT NULL DEFAULT 'AWAITING_RESPONSE',
    "statusLockedManual" BOOLEAN NOT NULL DEFAULT false,
    "lastContactedAt" DATETIME,
    "lastIncomingAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Contact" ("applicationStatus", "companyName", "createdAt", "hrEmail", "hrEmailNormalized", "hrName", "id", "lastContactedAt", "notes", "updatedAt") SELECT "applicationStatus", "companyName", "createdAt", "hrEmail", "hrEmailNormalized", "hrName", "id", "lastContactedAt", "notes", "updatedAt" FROM "Contact";
DROP TABLE "Contact";
ALTER TABLE "new_Contact" RENAME TO "Contact";
CREATE UNIQUE INDEX "Contact_hrEmailNormalized_key" ON "Contact"("hrEmailNormalized");
CREATE INDEX "Contact_companyName_idx" ON "Contact"("companyName");
CREATE INDEX "Contact_applicationStatus_idx" ON "Contact"("applicationStatus");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
