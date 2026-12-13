import {
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { User, UserRole } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../database/prisma.service";
import { AccessTokenPayload } from "./auth.types";

const REFRESH_COOKIE = "kora_refresh";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

interface AuthResult {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  private readonly accessTokenTtlSeconds: number;
  private readonly refreshTokenTtlDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {
    this.accessTokenTtlSeconds = this.readPositiveInteger(
      "JWT_ACCESS_TTL_SECONDS",
      900,
    );
    this.refreshTokenTtlDays = this.readPositiveInteger(
      "REFRESH_TOKEN_TTL_DAYS",
      7,
    );
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    if (
      !user ||
      !user.isActive ||
      user.deletedAt ||
      !(await argon2.verify(user.passwordHash, password))
    ) {
      throw new UnauthorizedException("Invalid email or password.");
    }

    return this.createSession(user);
  }

  async refresh(rawRefreshToken: string): Promise<AuthResult> {
    const now = new Date();
    const session = await this.prisma.authSession.findFirst({
      where: {
        tokenHash: this.hashToken(rawRefreshToken),
        revokedAt: null,
        expiresAt: { gt: now },
        user: { is: { isActive: true, deletedAt: null } },
      },
      include: { user: true },
    });

    if (!session) {
      throw new UnauthorizedException("Refresh token is invalid or expired.");
    }

    const refreshToken = this.createRefreshToken();
    const refreshTokenExpiresAt = this.refreshExpiry();
    const rotated = await this.prisma.authSession.updateMany({
      where: {
        id: session.id,
        tokenHash: session.tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        tokenHash: this.hashToken(refreshToken),
        expiresAt: refreshTokenExpiresAt,
        lastUsedAt: now,
      },
    });

    if (rotated.count !== 1) {
      throw new UnauthorizedException("Refresh token has already been used.");
    }

    return {
      accessToken: await this.signAccessToken(session.user, session.id),
      expiresIn: this.accessTokenTtlSeconds,
      refreshToken,
      refreshTokenExpiresAt,
      user: this.toPublicUser(session.user),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;

    await this.prisma.authSession.updateMany({
      where: {
        tokenHash: this.hashToken(rawRefreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  toPublicUser(user: Pick<User, "id" | "email" | "name" | "role">): PublicUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  }

  getRefreshCookieName(): string {
    return REFRESH_COOKIE;
  }

  getRefreshCookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.get<string>("NODE_ENV") === "production",
      sameSite: "lax" as const,
      path: "/api/v1/auth",
    };
  }

  getRefreshCookieMaxAge(): number {
    return this.refreshTokenTtlDays * 24 * 60 * 60 * 1000;
  }

  private async createSession(user: User): Promise<AuthResult> {
    const refreshToken = this.createRefreshToken();
    const refreshTokenExpiresAt = this.refreshExpiry();
    const session = await this.prisma.authSession.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: refreshTokenExpiresAt,
      },
    });

    return {
      accessToken: await this.signAccessToken(user, session.id),
      expiresIn: this.accessTokenTtlSeconds,
      refreshToken,
      refreshTokenExpiresAt,
      user: this.toPublicUser(user),
    };
  }

  private async signAccessToken(
    user: Pick<User, "id" | "email" | "role">,
    sessionId: string,
  ): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      sid: sessionId,
      email: user.email,
      role: user.role,
    };

    return this.jwtService.signAsync(payload);
  }

  private createRefreshToken(): string {
    return randomBytes(32).toString("base64url");
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.getRefreshCookieMaxAge());
  }

  private readPositiveInteger(name: string, fallback: number): number {
    const raw = this.config.get<string>(name);
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new Error(`${name} must be a positive integer.`);
    }
    return parsed;
  }
}
