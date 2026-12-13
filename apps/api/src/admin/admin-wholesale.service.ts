import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  WholesaleInquiryStatus,
} from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../database/prisma.service";
import {
  AdminWholesaleQueryDto,
  UpdateWholesaleStatusDto,
} from "./admin-wholesale.dto";

const inquiryTransitions: Record<
  WholesaleInquiryStatus,
  readonly WholesaleInquiryStatus[]
> = {
  NEW: [WholesaleInquiryStatus.CONTACTED, WholesaleInquiryStatus.CLOSED],
  CONTACTED: [WholesaleInquiryStatus.CLOSED],
  CLOSED: [],
};

@Injectable()
export class AdminWholesaleService {
  constructor(private readonly prisma: PrismaService) {}

  list(query: AdminWholesaleQueryDto) {
    return this.prisma.wholesaleInquiry.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.q
          ? {
              OR: [
                {
                  reference: {
                    contains: query.q.trim(),
                    mode: "insensitive",
                  },
                },
                {
                  name: { contains: query.q.trim(), mode: "insensitive" },
                },
                {
                  businessName: {
                    contains: query.q.trim(),
                    mode: "insensitive",
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async updateStatus(
    id: string,
    dto: UpdateWholesaleStatusDto,
    actor: AuthenticatedUser,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const inquiry = await transaction.wholesaleInquiry.findUnique({
        where: { id },
        select: { id: true, status: true },
      });
      if (!inquiry) throw new NotFoundException("Wholesale inquiry not found.");

      if (!inquiryTransitions[inquiry.status].includes(dto.status)) {
        throw new BadRequestException(
          `Inquiry cannot transition from ${inquiry.status} to ${dto.status}.`,
        );
      }

      const changed = await transaction.wholesaleInquiry.updateMany({
        where: { id, status: inquiry.status },
        data: { status: dto.status },
      });
      if (changed.count !== 1) {
        throw new ConflictException("Inquiry status changed concurrently.");
      }

      await transaction.auditLog.create({
        data: {
          actorId: actor.id,
          action: "wholesale.status_changed",
          entity: "WholesaleInquiry",
          entityId: id,
          metadata: {
            fromStatus: inquiry.status,
            toStatus: dto.status,
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.wholesaleInquiry.findUniqueOrThrow({
        where: { id },
      });
    });
  }
}
