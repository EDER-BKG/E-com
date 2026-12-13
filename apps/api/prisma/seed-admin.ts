import { PrismaClient, UserRole } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set.");
  }
  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });
  const user = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      name: process.env.ADMIN_NAME?.trim() || "Administrateur",
      role: UserRole.ADMIN,
    },
    update: {
      passwordHash,
      name: process.env.ADMIN_NAME?.trim() || "Administrateur",
      role: UserRole.ADMIN,
      isActive: true,
      deletedAt: null,
    },
  });
  await prisma.authSession.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  console.log("Admin account created or updated.");
}

main()
  .catch((error: unknown) => {
    console.error("Admin bootstrap failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
