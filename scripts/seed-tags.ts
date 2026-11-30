import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const TAGS = [
  { slug: "porog", nameRu: "порог" },
  { slug: "lestnica", nameRu: "лестница" },
  { slug: "krysha", nameRu: "крыша" },
  { slug: "fasad", nameRu: "фасад" },
  { slug: "dvor", nameRu: "двор" },
  { slug: "okno", nameRu: "окно" },
  { slug: "dver", nameRu: "дверь" },
  { slug: "interier", nameRu: "интерьер" },
  { slug: "detal", nameRu: "деталь" },
  { slug: "obshchiy", nameRu: "общий вид" },
];

async function main() {
  for (const tag of TAGS) {
    await prisma.tag.upsert({
      where: { slug: tag.slug },
      create: tag,
      update: { nameRu: tag.nameRu },
    });
  }
  console.log(`Seeded ${TAGS.length} tags`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
