import type { PrismaClient } from "@prisma/client";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, Response } from "express";
import type { makeAuth } from "./portal-auth.js";

const portalRoles = {
  student: ["STUDENT"],
  counsellor: ["COUNSELLOR"],
  admin: ["ADMIN", "SUPER_ADMIN"],
} satisfies Record<string, string[]>;

export type Portal = keyof typeof portalRoles;

export function makePortalAuthorization(
  db: PrismaClient,
  studentAuth: ReturnType<typeof makeAuth>,
  staffAuth: ReturnType<typeof makeAuth>,
) {
  return async (req: Request, res: Response, portal: Portal) => {
    res.set("Cache-Control", "private, no-store");
    const staff = portal !== "student";
    const auth = staff ? staffAuth : studentAuth;
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) {
      res.sendStatus(401);
      return;
    }

    const actor = await db.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, role: true, emailVerified: true, twoFactorEnabled: true, staffDisabledAt: true },
    });
    if (!actor?.emailVerified || !portalRoles[portal].includes(actor.role) || (staff && (!actor.twoFactorEnabled || actor.staffDisabledAt))) {
      res.sendStatus(403);
      return;
    }

    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("Origin") !== (process.env.FRONTEND_URL ?? "http://localhost:3000")) {
      res.sendStatus(403);
      return;
    }
    const { id, name, email, role, emailVerified, twoFactorEnabled } = actor;
    return { id, name, email, role, emailVerified, twoFactorEnabled };
  };
}

export type PortalAuthorization = ReturnType<typeof makePortalAuthorization>;
