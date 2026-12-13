import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus, Prisma, ProductStatus } from "@prisma/client";
import { PrismaService } from "../database/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { AdminOrderQueryDto, UpdateOrderStatusDto } from "./admin-orders.dto";

const allowedTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_CONTACT: [
    OrderStatus.AWAITING_PAYMENT,
    OrderStatus.PAID,
    OrderStatus.CANCELLED,
  ],
  AWAITING_PAYMENT: [
    OrderStatus.PAID,
    OrderStatus.PAYMENT_FAILED,
    OrderStatus.CANCELLED,
  ],
  PAID: [OrderStatus.SENT_TO_SUPPLIER, OrderStatus.REFUNDED],
  SENT_TO_SUPPLIER: [OrderStatus.SHIPPED, OrderStatus.REFUNDED],
  SHIPPED: [OrderStatus.DELIVERED, OrderStatus.REFUNDED],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
  PAYMENT_FAILED: [
    OrderStatus.AWAITING_PAYMENT,
    OrderStatus.CANCELLED,
  ],
};

@Injectable()
export class AdminOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: AdminOrderQueryDto) {
    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              {
                orderNumber: {
                  contains: query.q.trim(),
                  mode: "insensitive",
                },
              },
              {
                customerName: {
                  contains: query.q.trim(),
                  mode: "insensitive",
                },
              },
              { customerPhone: { contains: query.q.trim() } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: "asc" } },
          payments: true,
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    actor: AuthenticatedUser,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const order = await transaction.order.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          items: { select: { variantId: true, quantity: true } },
        },
      });
      if (!order) throw new NotFoundException("Order not found.");

      if (!allowedTransitions[order.status].includes(dto.status)) {
        throw new BadRequestException(
          `Order cannot transition from ${order.status} to ${dto.status}.`,
        );
      }

      const data: Prisma.OrderUpdateManyMutationInput = {
        status: dto.status,
        ...(dto.status === OrderStatus.SHIPPED
          ? { shippedAt: new Date() }
          : {}),
        ...(dto.status === OrderStatus.DELIVERED
          ? { deliveredAt: new Date() }
          : {}),
      };
      const updated = await transaction.order.updateMany({
        where: { id, status: order.status },
        data,
      });
      if (updated.count !== 1) {
        throw new ConflictException("Order status changed concurrently.");
      }

      await transaction.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: dto.status,
          changedBy: actor.id,
          reason: dto.reason?.trim() || null,
        },
      });

      if (dto.status === OrderStatus.CANCELLED) {
        for (const item of order.items) {
          if (!item.variantId) continue;

          const restocked = await transaction.productVariant.updateMany({
            where: {
              id: item.variantId,
              product: {
                is: { status: ProductStatus.ACTIVE, deletedAt: null },
              },
            },
            data: {
              stockQuantity: { increment: item.quantity },
              isAvailable: true,
            },
          });
          if (restocked.count === 0) {
            await transaction.productVariant.updateMany({
              where: { id: item.variantId },
              data: {
                stockQuantity: { increment: item.quantity },
                isAvailable: false,
              },
            });
          }
        }
      }

      return transaction.order.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          shippedAt: true,
          deliveredAt: true,
          updatedAt: true,
        },
      });
    });
  }
}
