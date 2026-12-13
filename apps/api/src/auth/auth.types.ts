import { UserRole } from "@prisma/client";
import { Request } from "express";

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  email: string;
  role: UserRole;
}

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
