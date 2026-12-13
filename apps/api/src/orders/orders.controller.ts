import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CreateOrderDto } from "./create-order.dto";
import { OrdersService } from "./orders.service";

@ApiTags("orders")
@Controller("orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Enregistrer une commande invitée avant la confirmation WhatsApp",
  })
  create(@Body() dto: CreateOrderDto) {
    return this.ordersService.createGuestOrder(dto);
  }
}
