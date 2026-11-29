import "dotenv/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import type { PrismaClient } from "@prisma/client";
import nodemailer from "nodemailer";

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? "127.0.0.1",
  port: Number(process.env.SMTP_PORT ?? 1025),
  secure: process.env.SMTP_SECURE === "true",
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
});
export async function mail(to: string, subject: string, text: string) {
  await transport.sendMail({ from: process.env.SMTP_FROM ?? "MEGA'S Education <noreply@example.test>", to, subject, text });
}

export function makeAuth(db: PrismaClient, staff: boolean) {
  const origin = process.env.FRONTEND_URL ?? "http://localhost:3000";
  const secret = staff ? process.env.STAFF_AUTH_SECRET : process.env.SESSION_SECRET;
  if (!secret || secret.length < 32 || (staff && secret === process.env.SESSION_SECRET)) {
    throw new Error("Configure distinct student and staff authentication secrets of at least 32 characters.");
  }
  return betterAuth({
    secret,
    baseURL: origin,
    basePath: staff ? "/api/auth/staff" : "/api/auth/student",
    database: prismaAdapter(db, { provider: "postgresql" }),
    trustedOrigins: [origin],
    advanced: { cookiePrefix: staff ? "megas-staff" : "megas-student", useSecureCookies: new URL(origin).protocol === "https:" },
    rateLimit: { enabled: true, window: 60, max: 30 },
    session: { expiresIn: staff ? 8 * 3600 : 7 * 86400 },
    user: {
      additionalFields: {
        mobile: { type: "string", required: false },
        acceptedTermsAt: { type: "date", required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: staff,
      requireEmailVerification: true,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => mail(user.email, "Reset your MEGA'S Education password", url),
    },
    emailVerification: {
      sendOnSignUp: !staff,
      sendVerificationEmail: async ({ user, url }) => mail(user.email, "Verify your MEGA'S Education email", url),
    },
    hooks: {
      before: createAuthMiddleware(async ctx => {
        if (ctx.path === "/sign-up/email" && !staff) {
          if (ctx.body?.consent !== true || !/^\+?[\d ()-]{8,20}$/.test(ctx.body?.mobile ?? "")) {
            throw new APIError("BAD_REQUEST", { message: "Enter your mobile number and confirm consent." });
          }
        }
        if (ctx.path === "/sign-in/email" || ctx.path === "/request-password-reset") {
          const email = ctx.body?.email;
          const user = typeof email === "string" ? await db.user.findUnique({ where: { email: email.trim().toLowerCase() } }) : null;
          if (user && ((user.role !== "STUDENT") !== staff || (staff && (!user.twoFactorEnabled || user.staffDisabledAt)))) {
            if (ctx.path === "/request-password-reset") return ctx.json({ status: true });
            throw new APIError("UNAUTHORIZED", { message: "Invalid email or password for this portal." });
          }
        }
      }),
    },
    databaseHooks: {
      user: { create: { before: async user => ({ data: { ...user, role: "STUDENT", acceptedTermsAt: new Date() } }) } },
    },
    plugins: staff ? [twoFactor({
      otpOptions: { storeOTP: "encrypted", sendOTP: async ({ user, otp }) => mail(user.email, "MEGA'S Education staff sign-in code", otp) },
    })] : [],
  });
}
