import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateWholesaleInquiryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessName?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  requestDetails!: string;
}
