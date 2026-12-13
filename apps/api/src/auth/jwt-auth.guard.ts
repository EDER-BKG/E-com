import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { UserRole } from "@prisma/client";
import { PrismaService } from "../database/prisma.service";
import { AccessTokenPayload, AuthenticatedRequest } from "./auth.types";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request =
      context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const [scheme, token] = authorization?.split(" ") ?? [];

    if (scheme !== "Bearer" || !token) {
      throw new UnauthorizedException("Authentication required.");
    }

    let payload: AccessTokenPayload;
    try {
      payload =
        await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired access token.");
    }

    if (
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string" ||
      typeof payload.email !== "string" ||
      !Object.values(UserRole).includes(payload.role)
    ) {
      throw new UnauthorizedException("Invalid access token.");
    }

    const session = await this.prisma.authSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { is: { isActive: true, deletedAt: null } },
      },
      select: {
        user: { select: { id: true, email: true, role: true } },
      },
    });

    if (!session) {
      throw new UnauthorizedException("Session is no longer active.");
    }

    request.user = {
      id: session.user.id,
      sessionId: payload.sid,
      email: session.user.email,
      role: session.user.role,
    };
    return true;
  }
}
