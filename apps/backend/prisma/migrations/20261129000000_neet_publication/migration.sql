CREATE TABLE "NeetDataset" (
    "version" TEXT PRIMARY KEY,
    "checksum" TEXT NOT NULL UNIQUE,
    "catalogue" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "stagedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    CHECK (("approvedAt" IS NULL) = ("approvedBy" IS NULL))
);

CREATE TABLE "NeetCutoff" (
    "datasetVersion" TEXT NOT NULL REFERENCES "NeetDataset"("version") ON DELETE RESTRICT ON UPDATE CASCADE,
    "optionId" TEXT NOT NULL,
    "year" INTEGER NOT NULL CHECK ("year" BETWEEN 2022 AND 2026),
    "rankType" TEXT NOT NULL CHECK ("rankType" IN ('AIR', 'State merit rank')),
    "openingRank" INTEGER NOT NULL CHECK ("openingRank" > 0),
    "closingRank" INTEGER NOT NULL CHECK ("closingRank" >= "openingRank"),
    "sourceUrl" TEXT NOT NULL,
    "sourceSha256" TEXT NOT NULL CHECK ("sourceSha256" ~ '^[a-f0-9]{64}$'),
    PRIMARY KEY ("datasetVersion", "optionId", "year", "rankType")
);
CREATE INDEX "NeetCutoff_datasetVersion_year_rankType_idx" ON "NeetCutoff"("datasetVersion", "year", "rankType");

CREATE TABLE "NeetPublication" (
    "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
    "version" TEXT NOT NULL UNIQUE REFERENCES "NeetDataset"("version") ON DELETE RESTRICT ON UPDATE CASCADE,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "NeetSavedPrediction" (
    "id" TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "datasetVersion" TEXT NOT NULL REFERENCES "NeetDataset"("version") ON DELETE RESTRICT ON UPDATE CASCADE,
    "input" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "NeetSavedPrediction_userId_createdAt_idx" ON "NeetSavedPrediction"("userId","createdAt");
