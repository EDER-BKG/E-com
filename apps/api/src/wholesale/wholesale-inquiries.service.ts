import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service";
import { CreateWholesaleInquiryDto } from "./create-wholesale-inquiry.dto";

@Injectable()
export class WholesaleInquiriesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateWholesaleInquiryDto) {
    const suffix = randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    return this.prisma.wholesaleInquiry.create({
      data: {
        reference: `KOR-W-${suffix}`,
        name: dto.name.trim(),
        businessName: dto.businessName?.trim() || null,
        requestDetails: dto.requestDetails.trim(),
      },
      select: {
        reference: true,
        status: true,
        createdAt: true,
      },
    });
  }
}
