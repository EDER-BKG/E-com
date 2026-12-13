import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, ProductStatus } from "@prisma/client";
import { PrismaService } from "../database/prisma.service";
import { CatalogQueryDto } from "./catalog.dto";

const publicProductRelations = {
  category: { select: { id: true, name: true, slug: true } },
  images: {
    orderBy: { position: "asc" as const },
    select: { url: true, alt: true, mediaType: true },
  },
  variants: {
    where: { isAvailable: true, stockQuantity: { gt: 0 } },
    orderBy: { createdAt: "asc" as const },
    select: { id: true, priceOverride: true, stockQuantity: true },
    take: 1,
  },
};

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async getCategories() {
    const categories = await this.prisma.category.findMany({
      where: {
        products: {
          some: { status: ProductStatus.ACTIVE, deletedAt: null },
        },
      },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        parentId: true,
      },
    });

    return categories;
  }

  async getProducts(query: CatalogQueryDto) {
    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.ACTIVE,
      deletedAt: null,
      ...(query.category ? { category: { slug: query.category } } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q.trim(), mode: "insensitive" } },
              {
                description: {
                  contains: query.q.trim(),
                  mode: "insensitive",
                },
              },
              {
                category: {
                  name: { contains: query.q.trim(), mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.pageSize;

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: publicProductRelations,
        orderBy: [{ createdAt: "desc" }, { name: "asc" }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: products.map((product) => this.toPublicProduct(product)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async getProductBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        slug,
        status: ProductStatus.ACTIVE,
        deletedAt: null,
      },
      include: publicProductRelations,
    });

    if (!product) throw new NotFoundException("Product not found.");
    return this.toPublicProduct(product);
  }

  private toPublicProduct(
    product: Prisma.ProductGetPayload<{ include: typeof publicProductRelations }>,
  ) {
    const variant = product.variants[0];
    const preview =
      product.images.find((media) => media.mediaType === "IMAGE") ??
      product.images[0];
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      category: product.category,
      price: variant?.priceOverride ?? product.basePrice,
      weightGrams: product.weightGrams,
      variantId: variant?.id ?? null,
      image: preview?.url ?? "",
      imageAlt: preview?.alt ?? product.name,
      media: product.images,
      stockQuantity: variant?.stockQuantity ?? 0,
      available: Boolean(variant),
    };
  }
}
