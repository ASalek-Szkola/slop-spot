import { PrismaClient } from '@prisma/client';
import "dotenv/config";

const prisma = new PrismaClient();

async function main() {
  const book = await prisma.book.create({
    data: {
      title: "Matematyka 2 - Poznać, zrozumieć",
      chapters: {
        create: [
          { title: "1. Przekształcenia wykresów funkcji" },
          { title: "2. Równania i nierówności z wartością bezwzględną i z parametrem" },
          { title: "3. Funkcja kwadratowa" },
          { title: "4. Geometria płaska – okręgi i koła" },
          { title: "5. Trygonometria" },
          { title: "6. Geometria analityczna" },
          { title: "7. Geometria płaska – rozwiązywanie trójkątów, pole trójkąta, pole koła" },
          { title: "8. Wielomiany" },
        ],
      },
    },
  });

  console.log({ book });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
