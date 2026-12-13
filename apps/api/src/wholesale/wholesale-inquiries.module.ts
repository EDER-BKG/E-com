import { Module } from "@nestjs/common";
import { WholesaleInquiriesController } from "./wholesale-inquiries.controller";
import { WholesaleInquiriesService } from "./wholesale-inquiries.service";

@Module({
  controllers: [WholesaleInquiriesController],
  providers: [WholesaleInquiriesService],
})
export class WholesaleInquiriesModule {}
