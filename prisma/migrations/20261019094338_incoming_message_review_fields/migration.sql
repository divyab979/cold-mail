-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_IncomingMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gmailMessageId" TEXT NOT NULL,
    "gmailThreadId" TEXT,
    "fromAddress" TEXT NOT NULL,
    "toAddress" TEXT,
    "subject" TEXT,
    "snippet" TEXT,
    "bodyText" TEXT,
    "inReplyTo" TEXT,
    "referencesHeader" TEXT,
    "receivedAt" DATETIME NOT NULL,
    "messageType" TEXT NOT NULL DEFAULT 'OTHER',
    "requiresReview" BOOLEAN NOT NULL DEFAULT false,
    "matchNotes" TEXT,
    "classificationError" TEXT,
    "outgoingEmailId" TEXT,
    "contactId" TEXT,
    "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IncomingMessage_outgoingEmailId_fkey" FOREIGN KEY ("outgoingEmailId") REFERENCES "OutgoingEmail" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "IncomingMessage_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_IncomingMessage" ("bodyText", "contactId", "fromAddress", "gmailMessageId", "gmailThreadId", "id", "inReplyTo", "messageType", "outgoingEmailId", "processedAt", "receivedAt", "referencesHeader", "snippet", "subject", "toAddress") SELECT "bodyText", "contactId", "fromAddress", "gmailMessageId", "gmailThreadId", "id", "inReplyTo", "messageType", "outgoingEmailId", "processedAt", "receivedAt", "referencesHeader", "snippet", "subject", "toAddress" FROM "IncomingMessage";
DROP TABLE "IncomingMessage";
ALTER TABLE "new_IncomingMessage" RENAME TO "IncomingMessage";
CREATE UNIQUE INDEX "IncomingMessage_gmailMessageId_key" ON "IncomingMessage"("gmailMessageId");
CREATE INDEX "IncomingMessage_gmailThreadId_idx" ON "IncomingMessage"("gmailThreadId");
CREATE INDEX "IncomingMessage_contactId_idx" ON "IncomingMessage"("contactId");
CREATE INDEX "IncomingMessage_messageType_idx" ON "IncomingMessage"("messageType");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
