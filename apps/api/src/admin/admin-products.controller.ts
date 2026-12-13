import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBody,
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { diskStorage } from "multer";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { AdminProductsService } from "./admin-products.service";
import {
  getProductMediaUploadDirectory,
  isSupportedProductMediaMimeType,
  ProductMediaStorageService,
} from "./product-media-storage.service";
import {
  CreateAdminProductDto,
  UpdateAdminProductDto,
} from "./admin-products.dto";
import { UserRole } from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";

@ApiTags("admin-products")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller("admin/products")
export class AdminProductsController {
  constructor(
    private readonly products: AdminProductsService,
    private readonly mediaStorage: ProductMediaStorageService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Lister les produits, y compris les brouillons" })
  list() {
    return this.products.list();
  }

  @Get("categories")
  @ApiOperation({ summary: "Lister toutes les catégories pour l’administration" })
  listCategories() {
    return this.products.listCategories();
  }

  @Post("media")
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: { file: { type: "string", format: "binary" } },
      required: ["file"],
    },
  })
  @ApiOperation({ summary: "Téléverser une image ou une vidéo de produit" })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          const temporaryDirectory = join(
            getProductMediaUploadDirectory(),
            ".tmp",
          );
          void mkdir(temporaryDirectory, { recursive: true })
            .then(() => callback(null, temporaryDirectory))
            .catch((error: unknown) =>
              callback(
                error instanceof Error ? error : new Error(String(error)),
                temporaryDirectory,
              ),
            );
        },
        filename: (_request, _file, callback) =>
          callback(null, `${randomUUID()}.upload`),
      }),
      limits: { fileSize: 100 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!isSupportedProductMediaMimeType(file.mimetype)) {
          callback(
            new BadRequestException("Unsupported image or video format."),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async uploadMedia(@UploadedFile() file: Express.Multer.File) {
    return this.mediaStorage.store(file);
  }

  @Delete("media/:filename")
  @ApiOperation({ summary: "Supprimer un média téléversé non utilisé" })
  deleteMedia(@Param("filename") filename: string) {
    return this.mediaStorage.deleteIfUnused(filename);
  }

  @Post()
  @ApiOperation({ summary: "Créer un produit et sa première variante" })
  create(
    @Body() dto: CreateAdminProductDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.products.create(dto, actor);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Modifier un produit" })
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminProductDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.products.update(id, dto, actor);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Archiver un produit sans supprimer son historique" })
  archive(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.products.archive(id, actor);
  }
}
