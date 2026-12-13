import { Controller, Get, Param, Query } from "@nestjs/common";
import {
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { CatalogQueryDto } from "./catalog.dto";
import { CatalogService } from "./catalog.service";

@ApiTags("catalog")
@Controller("catalog")
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get("categories")
  @ApiOperation({ summary: "Lister les catégories ayant des produits actifs" })
  getCategories() {
    return this.catalogService.getCategories();
  }

  @Get("products")
  @ApiOperation({ summary: "Parcourir les produits actifs" })
  @ApiQuery({ name: "q", required: false, description: "Recherche texte" })
  @ApiQuery({ name: "category", required: false, description: "Slug catégorie" })
  @ApiQuery({ name: "page", required: false, type: Number })
  @ApiQuery({ name: "pageSize", required: false, type: Number })
  getProducts(@Query() query: CatalogQueryDto) {
    return this.catalogService.getProducts(query);
  }

  @Get("products/:slug")
  @ApiOperation({ summary: "Afficher un produit actif par son slug" })
  @ApiParam({ name: "slug" })
  getProduct(@Param("slug") slug: string) {
    return this.catalogService.getProductBySlug(slug);
  }
}
