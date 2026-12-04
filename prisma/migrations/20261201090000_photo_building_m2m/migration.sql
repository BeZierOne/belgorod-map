-- BM-28: photo ↔ building many-to-many + shoot-coord index
CREATE TABLE "PhotoBuilding" (
    "photoId" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,

    CONSTRAINT "PhotoBuilding_pkey" PRIMARY KEY ("photoId","buildingId")
);

CREATE INDEX "PhotoBuilding_buildingId_idx" ON "PhotoBuilding"("buildingId");
CREATE INDEX "Photo_lat_lng_idx" ON "Photo"("lat", "lng");

ALTER TABLE "PhotoBuilding" ADD CONSTRAINT "PhotoBuilding_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PhotoBuilding" ADD CONSTRAINT "PhotoBuilding_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill join rows from legacy Photo.buildingId
INSERT INTO "PhotoBuilding" ("photoId", "buildingId")
SELECT "id", "buildingId" FROM "Photo"
ON CONFLICT DO NOTHING;
