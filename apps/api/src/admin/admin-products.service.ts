import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, ProductStatus } from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../database/prisma.service";
import {
  CreateAdminProductDto,
  UpdateAdminProductDto,
} from "./admin-products.dto";

@Injectable()
export class AdminProductsService {
  constructor(private readonly prisma: PrismaService) {}

  listCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true },
    });
  }

  list() {
    return this.prisma.product.findMany({
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { position: "asc" } },
        variants: { orderBy: { createdAt: "asc" } },
      },
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
    });
  }

  async create(dto: CreateAdminProductDto, actor: AuthenticatedUser) {
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
      select: { id: true },
    });
    if (!category) throw new NotFoundException("Category not found.");

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const product = await transaction.product.create({
          data: {
            name: dto.name.trim(),
            slug: dto.slug,
            description: dto.description.trim(),
            categoryId: dto.categoryId,
            status: dto.status ?? ProductStatus.DRAFT,
            basePrice: dto.basePrice,
            supplierCost: dto.supplierCost,
            weightGrams: dto.weightGrams ?? null,
            variants: {
              create: {
                sku: dto.sku.trim(),
                options: this.variantOptions(dto.variantOptions),
                stockQuantity: dto.stockQuantity,
                isAvailable: dto.stockQuantity > 0,
              },
            },
            images: {
              create: dto.media.map((media, position) => ({
                url: media.url,
                alt: media.alt?.trim() || dto.name.trim(),
                mediaType: media.mediaType,
                position,
              })),
            },
          },
          include: { category: true, images: true, variants: true },
        });

        await transaction.auditLog.create({
          data: {
            actorId: actor.id,
            action: "product.created",
            entity: "Product",
            entityId: product.id,
            metadata: {
              name: product.name,
              slug: product.slug,
            },
          },
        });

        return product;
      });
    } catch (error) {
      this.throwForUniqueConflict(error);
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateAdminProductDto,
    actor: AuthenticatedUser,
  ) {
    const current = await this.prisma.product.findUnique({
      where: { id },
      include: { variants: { orderBy: { createdAt: "asc" }, take: 1 } },
    });
    if (!current) throw new NotFoundException("Product not found.");

    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) throw new NotFoundException("Category not found.");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const product = await transaction.product.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description.trim() }
              : {}),
            ...(dto.categoryId !== undefined
              ? { categoryId: dto.categoryId }
              : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.status === ProductStatus.ACTIVE ? { deletedAt: null } : {}),
            ...(dto.basePrice !== undefined
              ? { basePrice: dto.basePrice }
              : {}),
            ...(dto.supplierCost !== undefined
              ? { supplierCost: dto.supplierCost }
              : {}),
            ...(dto.weightGrams !== undefined
              ? { weightGrams: dto.weightGrams }
              : {}),
          },
        });

        if (
          dto.sku !== undefined ||
          dto.variantOptions !== undefined ||
          dto.stockQuantity !== undefined ||
          dto.status === ProductStatus.ACTIVE
        ) {
          const existingVariant = current.variants[0];
          if (existingVariant) {
            const variantData: Prisma.ProductVariantUpdateManyMutationInput = {
              ...(dto.sku !== undefined ? { sku: dto.sku.trim() } : {}),
              ...(dto.variantOptions !== undefined
                ? { options: this.variantOptions(dto.variantOptions) }
                : {}),
              ...(dto.stockQuantity !== undefined
                ? {
                    stockQuantity: dto.stockQuantity,
                    isAvailable: dto.stockQuantity > 0,
                  }
                : dto.status === ProductStatus.ACTIVE &&
                    existingVariant.stockQuantity > 0
                  ? { isAvailable: true }
                  : {}),
            };
            if (dto.stockQuantity !== undefined) {
              const updated = await transaction.productVariant.updateMany({
                where: {
                  id: existingVariant.id,
                  ...(dto.expectedStockQuantity !== undefined
                    ? { stockQuantity: dto.expectedStockQuantity }
                    : {}),
                },
                data: variantData,
              });
              if (updated.count !== 1) {
                throw new ConflictException(
                  "Stock changed since this product was loaded. Refresh and retry.",
                );
              }
            } else {
              await transaction.productVariant.update({
                where: { id: existingVariant.id },
                data: variantData,
              });
            }
          } else if (dto.sku) {
            await transaction.productVariant.create({
              data: {
                productId: id,
                sku: dto.sku.trim(),
                options: this.variantOptions(dto.variantOptions),
                stockQuantity: dto.stockQuantity ?? 0,
                isAvailable: (dto.stockQuantity ?? 0) > 0,
              },
            });
          }
        }

        if (dto.media !== undefined) {
          await transaction.productImage.deleteMany({ where: { productId: id } });
          await transaction.productImage.createMany({
            data: dto.media.map((media, position) => ({
              productId: id,
              url: media.url,
              alt: media.alt?.trim() || product.name,
              mediaType: media.mediaType,
              position,
            })),
          });
        }

        await transaction.auditLog.create({
          data: {
            actorId: actor.id,
            action: "product.updated",
            entity: "Product",
            entityId: id,
            metadata: {
              changedFields: Object.keys(dto),
            },
          },
        });

        return transaction.product.findUniqueOrThrow({
          where: { id },
          include: { category: true, images: true, variants: true },
        });
      });
    } catch (error) {
      this.throwForUniqueConflict(error);
      throw error;
    }
  }

  async archive(id: string, actor: AuthenticatedUser) {
    return this.prisma.$transaction(async (transaction) => {
      const result = await transaction.product.updateMany({
        where: { id, deletedAt: null },
        data: { status: ProductStatus.ARCHIVED, deletedAt: new Date() },
      });
      if (result.count !== 1) throw new NotFoundException("Product not found.");

      await transaction.auditLog.create({
        data: {
          actorId: actor.id,
          action: "product.archived",
          entity: "Product",
          entityId: id,
        },
      });

      return { id, archived: true };
    });
  }

  private variantOptions(options?: Record<string, string>) {
    return (options ?? {}) as Prisma.InputJsonObject;
  }

  private throwForUniqueConflict(error: unknown): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictException(
        "A product with this slug or SKU already exists.",
      );
    }
  }
}
