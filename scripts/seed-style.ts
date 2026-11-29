import { PrismaClient } from "@prisma/client";
import { DEFAULT_MAP_STYLE } from "../src/lib/default-style";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.mapStyle.findFirst({ where: { isActive: true } });
  if (existing) {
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
