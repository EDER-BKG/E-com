import { WholesaleInquiryStatus } from "@prisma/client";
import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

export class AdminWholesaleQueryDto {
  @IsOptional()
  @IsEnum(WholesaleInquiryStatus)
  status?: WholesaleInquiryStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class UpdateWholesaleStatusDto {
  @IsEnum(WholesaleInquiryStatus)
  status!: WholesaleInquiryStatus;
}
