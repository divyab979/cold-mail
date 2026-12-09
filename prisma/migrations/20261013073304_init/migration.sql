-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyName" TEXT NOT NULL,
    "hrEmail" TEXT NOT NULL,
    "hrEmailNormalized" TEXT NOT NULL,
    "hrName" TEXT,
    "notes" TEXT,
    "applicationStatus" TEXT NOT NULL DEFAULT 'AWAITING_RESPONSE',
    "lastContactedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ResumeFile" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'current',
    "filename" TEXT NOT NULL,
    "storedPath" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SendingBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "templateId" TEXT,
    "subjectSnapshot" TEXT NOT NULL,
    "bodySnapshot" TEXT NOT NULL,
    "resumeFilename" TEXT,
    "resumePath" TEXT,
    "approvedAt" DATETIME,
    "sendStartedAt" DATETIME,
    "sendCompletedAt" DATETIME,
    "sendCap" INTEGER NOT NULL DEFAULT 50,
    "sendDelayMs" INTEGER NOT NULL DEFAULT 2000,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SendingBatch_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "EmailTemplate" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OutgoingEmail" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "deliveryStatus" TEXT NOT NULL DEFAULT 'NOT_SENT',
    "sendStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "gmailMessageId" TEXT,
    "gmailThreadId" TEXT,
    "sentAt" DATETIME,
    "errorDetails" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "OutgoingEmail_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "SendingBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OutgoingEmail_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IncomingMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gmailMessageId" TEXT NOT NULL,
    "gmailThreadId" TEXT,
    "fromAddress" TEXT NOT NULL,
    "toAddress" TEXT,
    "subject" TEXT,
    "snippet" TEXT,
    "bodyText" TEXT,
    "receivedAt" DATETIME NOT NULL,
    "messageType" TEXT NOT NULL DEFAULT 'OTHER',
    "outgoingEmailId" TEXT,
    "contactId" TEXT,
    "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IncomingMessage_outgoingEmailId_fkey" FOREIGN KEY ("outgoingEmailId") REFERENCES "OutgoingEmail" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "IncomingMessage_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BounceEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "incomingMessageId" TEXT NOT NULL,
    "outgoingEmailId" TEXT,
    "detectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    CONSTRAINT "BounceEvent_incomingMessageId_fkey" FOREIGN KEY ("incomingMessageId") REFERENCES "IncomingMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BounceEvent_outgoingEmailId_fkey" FOREIGN KEY ("outgoingEmailId") REFERENCES "OutgoingEmail" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ApplicationStatusHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contactId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "previousStatus" TEXT,
    "incomingMessageId" TEXT,
    "confidence" REAL,
    "isManual" BOOLEAN NOT NULL DEFAULT false,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "classifiedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApplicationStatusHistory_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ApplicationStatusHistory_incomingMessageId_fkey" FOREIGN KEY ("incomingMessageId") REFERENCES "IncomingMessage" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProcessingCheckpoint" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "lastValue" TEXT,
    "lastRunAt" DATETIME,
    "lastSuccessAt" DATETIME,
    "isRunning" BOOLEAN NOT NULL DEFAULT false,
    "lastError" TEXT
);

-- CreateTable
CREATE TABLE "OAuthCredentials" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'gmail',
    "email" TEXT,
    "accessTokenEncrypted" TEXT,
    "refreshTokenEncrypted" TEXT,
    "expiryDate" DATETIME,
    "scopes" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Contact_hrEmailNormalized_key" ON "Contact"("hrEmailNormalized");

-- CreateIndex
CREATE INDEX "Contact_companyName_idx" ON "Contact"("companyName");

-- CreateIndex
CREATE INDEX "Contact_applicationStatus_idx" ON "Contact"("applicationStatus");

-- CreateIndex
CREATE INDEX "SendingBatch_status_idx" ON "SendingBatch"("status");

-- CreateIndex
CREATE UNIQUE INDEX "OutgoingEmail_gmailMessageId_key" ON "OutgoingEmail"("gmailMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "OutgoingEmail_idempotencyKey_key" ON "OutgoingEmail"("idempotencyKey");

-- CreateIndex
CREATE INDEX "OutgoingEmail_batchId_sendStatus_idx" ON "OutgoingEmail"("batchId", "sendStatus");

-- CreateIndex
CREATE INDEX "OutgoingEmail_contactId_idx" ON "OutgoingEmail"("contactId");

-- CreateIndex
CREATE INDEX "OutgoingEmail_gmailThreadId_idx" ON "OutgoingEmail"("gmailThreadId");

-- CreateIndex
CREATE UNIQUE INDEX "IncomingMessage_gmailMessageId_key" ON "IncomingMessage"("gmailMessageId");

-- CreateIndex
CREATE INDEX "IncomingMessage_gmailThreadId_idx" ON "IncomingMessage"("gmailThreadId");

-- CreateIndex
CREATE INDEX "IncomingMessage_contactId_idx" ON "IncomingMessage"("contactId");

-- CreateIndex
CREATE INDEX "IncomingMessage_messageType_idx" ON "IncomingMessage"("messageType");
