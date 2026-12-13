import {
  BadRequestException,
  Injectable,
} from "@nestjs/common";
import { OrderStatus, ProductStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service";
import { CreateOrderDto } from "./create-order.dto";

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async createGuestOrder(dto: CreateOrderDto) {
    const quantities = new Map<string, number>();
    for (const item of dto.items) {
      const quantity = (quantities.get(item.variantId) ?? 0) + item.quantity;
      if (quantity > 100) {
        throw new BadRequestException("Each product is limited to 100 units.");
      }
      quantities.set(item.variantId, quantity);
    }

    return this.prisma.$transaction(async (transaction) => {
      const variants = await transaction.productVariant.findMany({
        where: {
          id: { in: [...quantities.keys()] },
          isAvailable: true,
          product: {
            is: {
              status: ProductStatus.ACTIVE,
              deletedAt: null,
            },
          },
        },
        include: {
          product: { select: { id: true, name: true, basePrice: true } },
        },
      });

      if (variants.length !== quantities.size) {
        throw new BadRequestException(
          "One or more selected products are no longer available.",
        );
      }

      const variantById = new Map(variants.map((variant) => [variant.id, variant]));
      const orderItems = [];
      for (const [variantId, quantity] of quantities) {
        const variant = variantById.get(variantId);
        if (!variant) {
          throw new BadRequestException("Selected product variant not found.");
        }
        if (variant.stockQuantity < quantity) {
          throw new BadRequestException(
            `Insufficient stock for ${variant.product.name}.`,
          );
        }

        const decremented = await transaction.productVariant.updateMany({
          where: {
            id: variant.id,
            isAvailable: true,
            stockQuantity: { gte: quantity },
            product: {
              is: {
                status: ProductStatus.ACTIVE,
                deletedAt: null,
              },
            },
          },
          data: { stockQuantity: { decrement: quantity } },
        });
        if (decremented.count !== 1) {
          throw new BadRequestException(
            `Stock changed while creating the order for ${variant.product.name}. Please retry.`,
          );
        }

        if (variant.stockQuantity === quantity) {
          await transaction.productVariant.updateMany({
            where: { id: variant.id, stockQuantity: 0 },
            data: { isAvailable: false },
          });
        }

        const unitPrice = variant.priceOverride ?? variant.product.basePrice;
        orderItems.push({
          variantId: variant.id,
          productNameSnapshot: variant.product.name,
          variantSnapshot:
            typeof variant.options === "object" && variant.options !== null
              ? variant.options
              : undefined,
          unitPriceSnapshot: unitPrice,
          quantity,
        });
      }

      const subtotal = orderItems.reduce(
        (sum, item) => sum + item.unitPriceSnapshot * item.quantity,
        0,
      );
      if (!Number.isSafeInteger(subtotal)) {
        throw new BadRequestException("Order total exceeds the supported limit.");
      }

      return transaction.order.create({
        data: {
          orderNumber: `KOR-${randomUUID().slice(0, 8).toUpperCase()}`,
          customerName: dto.customerName.trim(),
          customerPhone: dto.customerPhone.trim(),
          customerEmail: dto.customerEmail?.trim().toLowerCase() || null,
          shippingAddress: { details: dto.deliveryAddress.trim() },
          subtotal,
          total: subtotal,
          status: OrderStatus.PENDING_CONTACT,
          paymentMethod: "WHATSAPP",
          items: { create: orderItems },
          statusHistory: {
            create: {
              toStatus: OrderStatus.PENDING_CONTACT,
              reason: "Order submitted from storefront.",
            },
          },
        },
        select: {
          orderNumber: true,
          currency: true,
          subtotal: true,
          shippingFee: true,
          total: true,
          status: true,
          items: {
            select: {
              productNameSnapshot: true,
              unitPriceSnapshot: true,
              quantity: true,
              variantSnapshot: true,
            },
          },
        },
      });
    });
  }
}
