-- Rubric moves from six fixed columns to a JSON map. Non-destructive: the old
-- columns stay (nullable) so any existing score rows are preserved.
ALTER TABLE "scores"
  ADD COLUMN "criteria" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "overriddenById" TEXT,
  ALTER COLUMN "agenticCapability" DROP NOT NULL,
  ALTER COLUMN "innovation" DROP NOT NULL,
  ALTER COLUMN "technicalImplementation" DROP NOT NULL,
  ALTER COLUMN "problemRelevance" DROP NOT NULL,
  ALTER COLUMN "userExperience" DROP NOT NULL,
  ALTER COLUMN "demoPresentation" DROP NOT NULL;

-- Carry any legacy scores across so they stay visible.
UPDATE "scores" SET "criteria" = jsonb_build_object(
  'agenticCapability', "agenticCapability", 'innovation', "innovation",
  'technicalImplementation', "technicalImplementation", 'problemRelevance', "problemRelevance",
  'userExperience', "userExperience", 'demoPresentation', "demoPresentation")
WHERE "agenticCapability" IS NOT NULL;
