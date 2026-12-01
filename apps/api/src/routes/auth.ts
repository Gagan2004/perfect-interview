import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { loadApiEnv } from "../config/env.js";
import {
  AUTH_COOKIE_NAME,
  requireAuth,
  signSessionToken,
  type AuthedRequest,
} from "../middleware/auth.js";
import { UserModel } from "../models/User.js";

const RegisterSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
  name: z.string().min(2, "Name must be at least 2 characters.").max(80),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function setSessionCookie(res: Response, token: string): void {
  const env = loadApiEnv();
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function createAuthRouter(): Router {
  const router = Router();

  router.post("/register", async (req, res) => {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid registration input",
        },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      res.status(409).json({
        error: {
          code: "EMAIL_EXISTS",
          message: "An account with that email already exists.",
        },
      });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await UserModel.create({
      email,
      name: parsed.data.name.trim(),
      passwordHash,
    });

    const user = {
      id: String(created._id),
      email: created.email,
      name: created.name,
    };
    const token = signSessionToken(user);
    setSessionCookie(res, token);

    res.status(201).json({ user, token });
  });

  router.post("/login", async (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Please provide both email and password.",
        },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase().trim();
    const found = await UserModel.findOne({ email });
    if (!found) {
      res.status(401).json({
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        },
      });
      return;
    }

    const matches = await bcrypt.compare(parsed.data.password, found.passwordHash);
    if (!matches) {
      res.status(401).json({
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        },
      });
      return;
    }

    const user = {
      id: String(found._id),
      email: found.email,
      name: found.name,
    };
    const token = signSessionToken(user);
    setSessionCookie(res, token);

    res.json({ user, token });
  });

  router.post("/logout", (_req, res) => {
    const env = loadApiEnv();
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.cookieSecure,
      sameSite: env.cookieSameSite,
      path: "/",
    });
    res.json({ ok: true });
  });

  router.get("/me", requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  return router;
}
