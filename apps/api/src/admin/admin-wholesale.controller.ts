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
import {
  AdminWholesaleQueryDto,
  UpdateWholesaleStatusDto,
} from "./admin-wholesale.dto";
import { AdminWholesaleService } from "./admin-wholesale.service";

@ApiTags("admin-wholesale")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller("admin/wholesale-inquiries")
export class AdminWholesaleController {
  constructor(private readonly inquiries: AdminWholesaleService) {}

  @Get()
  @ApiOperation({ summary: "Lister les demandes professionnelles" })
  @ApiQuery({ name: "status", required: false })
  @ApiQuery({ name: "q", required: false })
  list(@Query() query: AdminWholesaleQueryDto) {
    return this.inquiries.list(query);
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Mettre à jour le suivi d’une demande grossiste" })
  updateStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateWholesaleStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inquiries.updateStatus(id, dto, actor);
  }
}
