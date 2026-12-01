import { PrismaClient } from "@prisma/client";
import {
  DEFAULT_MAP_STYLE,
  isLegacyRasterBasemap,
  isStaleShippedBasemap,
} from "../src/lib/default-style";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.mapStyle.findFirst({ where: { isActive: true } });
  if (existing) {
    if (
      isLegacyRasterBasemap(existing.styleJson) ||
      isStaleShippedBasemap(existing.styleJson)
    ) {
      const updated = await prisma.mapStyle.update({
        where: { id: existing.id },
        data: {
          name: DEFAULT_MAP_STYLE.name,
          styleJson: DEFAULT_MAP_STYLE,
          isDraft: false,
        },
      });
      console.log("Updated active style to shipped default:", updated.id);
      return;
    }
    console.log("Active style already present:", existing.name);
    return;
  }
  const style = await prisma.mapStyle.create({
    data: {
      name: DEFAULT_MAP_STYLE.name,
      styleJson: DEFAULT_MAP_STYLE,
      isActive: true,
      isDraft: false,
    },
  });
  console.log("Created active style:", style.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
