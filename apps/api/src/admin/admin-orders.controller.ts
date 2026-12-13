import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminOrderQueryDto, UpdateOrderStatusDto } from "./admin-orders.dto";
import { AdminOrdersService } from "./admin-orders.service";

@ApiTags("admin-orders")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller("admin/orders")
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  @Get()
  @ApiOperation({ summary: "Rechercher les commandes et leur historique" })
  @ApiQuery({ name: "status", required: false })
  @ApiQuery({ name: "q", required: false })
  list(@Query() query: AdminOrderQueryDto) {
    return this.orders.list(query);
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Faire évoluer le statut d’une commande" })
  updateStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orders.updateStatus(id, dto, actor);
  }
}
