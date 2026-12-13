import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminController } from "./admin.controller";
import { AdminOrdersController } from "./admin-orders.controller";
import { AdminOrdersService } from "./admin-orders.service";
import { AdminProductsController } from "./admin-products.controller";
import { AdminProductsService } from "./admin-products.service";
import { ProductMediaStorageService } from "./product-media-storage.service";
import { AdminWholesaleController } from "./admin-wholesale.controller";
import { AdminWholesaleService } from "./admin-wholesale.service";

@Module({
  imports: [AuthModule],
  controllers: [
    AdminController,
    AdminOrdersController,
    AdminProductsController,
    AdminWholesaleController,
  ],
  providers: [
    AdminOrdersService,
    AdminProductsService,
    AdminWholesaleService,
    ProductMediaStorageService,
  ],
})
export class AdminModule {}
