import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { loadApiEnv } from "../config/env.js";

export const AUTH_COOKIE_NAME = "trao_session";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
}

export function signSessionToken(user: AuthenticatedUser): string {
  const { jwtSecret } = loadApiEnv();
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name },
    jwtSecret,
    { expiresIn: "7d" }
  );
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { jwtSecret } = loadApiEnv();
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
  const sseQueryToken =
    req.method === "GET" && req.path.endsWith("/stream") && typeof req.query.token === "string"
      ? req.query.token
      : undefined;

  const token = cookieToken || bearerToken || sseQueryToken;
  if (!token) {
    res.status(401).json({
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication required. Please log in.",
      },
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as {
      sub: string;
      email: string;
      name: string;
    };
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
    };
    next();
  } catch (err) {
    const isExpired = err instanceof jwt.TokenExpiredError;
    res.status(401).json({
      error: {
        code: isExpired ? "SESSION_EXPIRED" : "INVALID_SESSION",
        message: isExpired
          ? "Your session has expired. Please log in again."
          : "Invalid session token. Please log in again.",
      },
    });
  }
}
