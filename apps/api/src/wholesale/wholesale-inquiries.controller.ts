import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CreateWholesaleInquiryDto } from "./create-wholesale-inquiry.dto";
import { WholesaleInquiriesService } from "./wholesale-inquiries.service";

@ApiTags("wholesale")
@Controller("wholesale-inquiries")
export class WholesaleInquiriesController {
  constructor(private readonly inquiries: WholesaleInquiriesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Enregistrer une demande d’achat en gros" })
  create(@Body() dto: CreateWholesaleInquiryDto) {
    return this.inquiries.create(dto);
  }
}
