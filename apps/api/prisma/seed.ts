import { PrismaClient, ProductStatus, UserRole } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set to seed an admin.");
  }
  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });
  await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      name: process.env.ADMIN_NAME?.trim() || "Administrateur",
      role: UserRole.ADMIN,
    },
    update: {},
  });

  const categories = await Promise.all([
    prisma.category.upsert({
      where: { slug: "maison" },
      create: { name: "Maison", slug: "maison", position: 1 },
      update: { name: "Maison", position: 1 },
    }),
    prisma.category.upsert({
      where: { slug: "tech" },
      create: { name: "Tech", slug: "tech", position: 2 },
      update: { name: "Tech", position: 2 },
    }),
    prisma.category.upsert({
      where: { slug: "style" },
      create: { name: "Style", slug: "style", position: 3 },
      update: { name: "Style", position: 3 },
    }),
    prisma.category.upsert({
      where: { slug: "bien-etre" },
      create: { name: "Bien-être", slug: "bien-etre", position: 4 },
      update: { name: "Bien-être", position: 4 },
    }),
  ]);
  const categoryIds = Object.fromEntries(
    categories.map((category) => [category.slug, category.id]),
  );

  await prisma.product.updateMany({
    where: { slug: { in: ["lampe-ambiance-led", "sac-urbain-compact"] } },
    data: { status: ProductStatus.ARCHIVED },
  });

  const products = [
    {
      slug: "casque-sans-fil-studio",
      name: "Casque sans fil Studio",
      description: "Un casque confortable pour écouter vos playlists au quotidien.",
      categorySlug: "tech",
      basePrice: 18500,
      sku: "KORA-CASQUE-01",
      options: { color: "Sable" },
      image:
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "sac-a-main-sola",
      name: "Sac à main Sola",
      description: "Un sac élégant et pratique pour accompagner vos journées.",
      categorySlug: "style",
      basePrice: 22000,
      sku: "KORA-SAC-SOLA",
      options: { color: "Rose" },
      image:
        "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "lampe-de-table-aura",
      name: "Lampe de table Aura",
      description: "Une lumière douce pour créer une ambiance apaisante.",
      categorySlug: "maison",
      basePrice: 14500,
      sku: "KORA-LAMPE-AURA",
      options: { color: "Sauge" },
      image:
        "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "montre-minimaliste",
      name: "Montre minimaliste",
      description: "Une montre épurée qui s’accorde facilement à votre style.",
      categorySlug: "style",
      basePrice: 19900,
      sku: "KORA-MONTRE-01",
      options: { color: "Bleu" },
      image:
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "ecouteurs-flow",
      name: "Écouteurs Flow",
      description: "Des écouteurs sans fil compacts pour vos déplacements.",
      categorySlug: "tech",
      basePrice: 12500,
      sku: "KORA-ECOUTEURS-01",
      options: { color: "Lavande" },
      image:
        "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "bouteille-isotherme-noma",
      name: "Bouteille isotherme Noma",
      description: "Une bouteille réutilisable pour garder votre boisson à portée de main.",
      categorySlug: "bien-etre",
      basePrice: 8900,
      sku: "KORA-BOUTEILLE-01",
      options: { color: "Menthe" },
      image:
        "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "lunettes-de-soleil-sol",
      name: "Lunettes de soleil Sol",
      description: "Des lunettes de soleil légères au style intemporel.",
      categorySlug: "style",
      basePrice: 9900,
      sku: "KORA-LUNETTES-SOL",
      options: { color: "Écaille" },
      image:
        "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=900&q=85",
    },
    {
      slug: "diffuseur-de-parfum",
      name: "Diffuseur de parfum",
      description: "Un diffuseur décoratif pour parfumer délicatement votre intérieur.",
      categorySlug: "maison",
      basePrice: 11900,
      sku: "KORA-DIFFUSEUR-01",
      options: { color: "Pêche" },
      image:
        "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=85",
    },
  ];

  for (const product of products) {
    const categoryId = categoryIds[product.categorySlug];
    if (!categoryId) throw new Error(`Missing category ${product.categorySlug}.`);
    const savedProduct = await prisma.product.upsert({
      where: { slug: product.slug },
      create: {
        name: product.name,
        slug: product.slug,
        description: product.description,
        categoryId,
        basePrice: product.basePrice,
        status: ProductStatus.ACTIVE,
      },
      update: {
        name: product.name,
        description: product.description,
        categoryId,
        basePrice: product.basePrice,
        status: ProductStatus.ACTIVE,
        deletedAt: null,
      },
    });

    await prisma.productVariant.upsert({
      where: { sku: product.sku },
      create: {
        productId: savedProduct.id,
        sku: product.sku,
        options: product.options,
        stockQuantity: 20,
      },
      update: {
        productId: savedProduct.id,
        options: product.options,
        isAvailable: true,
      },
    });

    const existingImage = await prisma.productImage.findFirst({
      where: { productId: savedProduct.id, url: product.image },
    });
    if (!existingImage) {
      await prisma.productImage.create({
        data: {
          productId: savedProduct.id,
          url: product.image,
          alt: product.name,
        },
      });
    }
  }

  console.log(`Seed completed for admin ${email} and demo catalog.`);
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
