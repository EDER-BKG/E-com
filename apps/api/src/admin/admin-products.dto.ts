import { PartialType } from "@nestjs/swagger";
import { ProductMediaType, ProductStatus } from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export class AdminProductMediaDto {
  @IsEnum(ProductMediaType)
  mediaType!: ProductMediaType;

  @IsString()
  @Matches(
    /^(?:https?:\/\/[^\s/]+(?:\/[^\s]*)?|\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpe?g|png|webp|mp4|webm))$/i,
  )
  @MaxLength(2000)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  alt?: string;
}

export class CreateAdminProductDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(140)
  slug!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description!: string;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  basePrice!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  stockQuantity!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  expectedStockQuantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  weightGrams?: number;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  sku!: string;

  @IsOptional()
  @IsObject()
  variantOptions?: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  supplierCost?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AdminProductMediaDto)
  media!: AdminProductMediaDto[];
}

export class UpdateAdminProductDto extends PartialType(CreateAdminProductDto) {}
