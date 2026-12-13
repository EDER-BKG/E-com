-- CreateEnum
CREATE TYPE "wholesale_inquiry_status" AS ENUM ('NEW', 'CONTACTED', 'CLOSED');

-- CreateTable
CREATE TABLE "wholesale_inquiries" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "business_name" TEXT,
    "request_details" TEXT NOT NULL,
    "status" "wholesale_inquiry_status" NOT NULL DEFAULT 'NEW',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wholesale_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wholesale_inquiries_reference_key" ON "wholesale_inquiries"("reference");

-- CreateIndex
CREATE INDEX "wholesale_inquiries_status_created_at_idx" ON "wholesale_inquiries"("status", "created_at");
