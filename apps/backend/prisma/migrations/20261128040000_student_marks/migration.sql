ALTER TABLE "StudentProfile" ADD COLUMN "examName" TEXT, ADD COLUMN "marksPercent" DOUBLE PRECISION;
ALTER TABLE "StudentProfile" ADD CONSTRAINT "marks_percent_range" CHECK ("marksPercent" BETWEEN 0 AND 100);
