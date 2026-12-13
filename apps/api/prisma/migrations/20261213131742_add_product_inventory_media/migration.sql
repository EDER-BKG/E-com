-- CreateEnum
CREATE TYPE "product_media_type" AS ENUM ('IMAGE', 'VIDEO');

-- AlterTable
ALTER TABLE "product_images" ADD COLUMN     "media_type" "product_media_type" NOT NULL DEFAULT 'IMAGE';

-- AlterTable
ALTER TABLE "product_variants" ADD COLUMN     "stock_quantity" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "weight_grams" INTEGER;
