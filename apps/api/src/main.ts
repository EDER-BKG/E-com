import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { getProductMediaUploadDirectory } from "./admin/product-media-storage.service";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  app.setGlobalPrefix("api/v1");
  app.use(cookieParser());
  if (config.get<string>("TRUST_PROXY") === "true") {
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  }
  app.enableCors({
    origin: config.get<string>("WEB_ORIGIN", "http://localhost:3000"),
    credentials: true,
  });
  const uploadDirectory = getProductMediaUploadDirectory(
    config.get<string>("UPLOAD_DIR"),
  );
  await mkdir(join(uploadDirectory, ".tmp"), { recursive: true });
  app.useStaticAssets(uploadDirectory, {
    prefix: "/uploads/",
    setHeaders: (response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Disposition", "inline");
    },
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("LABOUTIK API")
    .setDescription("API du catalogue et des commandes LABOUTIK.")
    .setVersion("1.0")
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  const port = Number(config.get("PORT", "3001"));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  await app.listen(port, "0.0.0.0");
}

void bootstrap();
