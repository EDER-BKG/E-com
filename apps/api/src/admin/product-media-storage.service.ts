import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProductMediaType } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { mkdir, open, rename, rm, unlink } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import { PrismaService } from "../database/prisma.service";

const imageLimit = 15 * 1024 * 1024;
const videoLimit = 100 * 1024 * 1024;
const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
]);

export function isSupportedProductMediaMimeType(mimeType: string): boolean {
  return allowedMimeTypes.has(mimeType);
}

type DetectedMedia = {
  extension: string;
  mediaType: ProductMediaType;
  mimeType: string;
};

export function getProductMediaUploadDirectory(configured?: string): string {
  const path = configured?.trim() || join(process.cwd(), "uploads");
  return isAbsolute(path) ? resolve(path) : resolve(process.cwd(), path);
}

@Injectable()
export class ProductMediaStorageService {
  private readonly uploadDirectory: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.uploadDirectory = getProductMediaUploadDirectory(
      config.get<string>("UPLOAD_DIR"),
    );
  }

  getUploadDirectory(): string {
    return this.uploadDirectory;
  }

  async store(file: Express.Multer.File) {
    if (!file?.path) {
      throw new BadRequestException("Select an image or video to upload.");
    }

    let stored = false;
    try {
      if (!isSupportedProductMediaMimeType(file.mimetype)) {
        throw new BadRequestException("Unsupported image or video format.");
      }

      const detected = await this.detectMedia(file.path);
      if (!detected || detected.mimeType !== file.mimetype) {
        throw new BadRequestException(
          "The uploaded file content does not match a supported format.",
        );
      }

      const limit =
        detected.mediaType === ProductMediaType.IMAGE ? imageLimit : videoLimit;
      if (file.size > limit) {
        throw new BadRequestException(
          detected.mediaType === ProductMediaType.IMAGE
            ? "Images must be 15 MB or smaller."
            : "Videos must be 100 MB or smaller.",
        );
      }

      const filename = `${randomUUID()}${detected.extension}`;
      const destination = join(this.uploadDirectory, filename);
      await rename(file.path, destination);
      stored = true;

      return {
        url: `/uploads/${filename}`,
        mediaType: detected.mediaType,
      };
    } finally {
      if (!stored) await rm(file.path, { force: true });
    }
  }

  async deleteIfUnused(filename: string) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpe?g|png|webp|mp4|webm)$/i.test(
        filename,
      )
    ) {
      throw new BadRequestException("Invalid uploaded media identifier.");
    }

    const url = `/uploads/${filename}`;
    const references = await this.prisma.productImage.count({ where: { url } });
    if (references > 0) {
      throw new ConflictException(
        "This media is still attached to a product. Remove it from the product first.",
      );
    }

    try {
      await unlink(join(this.uploadDirectory, filename));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new NotFoundException("Uploaded media was not found.");
      }
      throw error;
    }

    return { deleted: true };
  }

  private async detectMedia(path: string): Promise<DetectedMedia | null> {
    const handle = await open(path, "r");
    const header = Buffer.alloc(12);
    let bytesRead: number;
    try {
      ({ bytesRead } = await handle.read(header, 0, header.length, 0));
    } finally {
      await handle.close();
    }

    if (
      bytesRead >= 8 &&
      header.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
    ) {
      return {
        extension: ".png",
        mediaType: ProductMediaType.IMAGE,
        mimeType: "image/png",
      };
    }
    if (
      bytesRead >= 3 &&
      header[0] === 0xff &&
      header[1] === 0xd8 &&
      header[2] === 0xff
    ) {
      return {
        extension: ".jpg",
        mediaType: ProductMediaType.IMAGE,
        mimeType: "image/jpeg",
      };
    }
    if (
      bytesRead >= 12 &&
      header.toString("ascii", 0, 4) === "RIFF" &&
      header.toString("ascii", 8, 12) === "WEBP"
    ) {
      return {
        extension: ".webp",
        mediaType: ProductMediaType.IMAGE,
        mimeType: "image/webp",
      };
    }
    if (
      bytesRead >= 8 &&
      header.toString("ascii", 4, 8) === "ftyp"
    ) {
      return {
        extension: ".mp4",
        mediaType: ProductMediaType.VIDEO,
        mimeType: "video/mp4",
      };
    }
    if (
      bytesRead >= 4 &&
      header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
    ) {
      return {
        extension: ".webm",
        mediaType: ProductMediaType.VIDEO,
        mimeType: "video/webm",
      };
    }
    return null;
  }
}
