import { Prisma, type PrismaClient } from "@prisma/client";
import { Router, type Express, type Request, type Response } from "express";
import { z } from "zod";
import type { Portal, PortalAuthorization } from "../../authorization.js";

export const id = z.string().min(1).max(100);
export const title = z.string().trim().min(3).max(150);
export const body = z.string().trim().min(2).max(5000);
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(90);
export const time = z.iso.datetime({ offset: true }).transform(value => new Date(value));
export const link = z.url({ protocol: /^https$/ }).max(500).refine(value => URL.canParse(value) && !new URL(value).username && !new URL(value).password);
export const page = z.coerce.number().int().min(1).max(2000).default(1);
export const communityText = (value: string) => !/(?:\b[^\s@]+@[^\s@]+\.\w+\b|\+?\d(?:[ -]?\d){9,}|https?:\/\/|www\.|<(?:script|iframe)\b)/i.test(value);
export class EngagementError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export const missing = () => new EngagementError(404, "Record unavailable.");
export const conflict = (message: string) => new EngagementError(409, message);
export const invalid = (message: string) => new EngagementError(422, message);
export const limited = () => new EngagementError(429, "Too many recent submissions. Try again shortly.");
export type Actor = NonNullable<Awaited<ReturnType<PortalAuthorization>>>;
export function portalRouter(app: Express, authorize: PortalAuthorization, portal: Portal) {
  const router = Router();
  app.use(`/api/v1/${portal}/engagement`, router);
  const route = (handler: (req: Request, res: Response, actor: Actor) => Promise<unknown>) => async (req: Request, res: Response) => {
    const actor = await authorize(req, res, portal);
    if (!actor) return;
    try { await handler(req, res, actor); }
    catch (error) {
      const expected = error instanceof EngagementError ? error
        : error instanceof z.ZodError ? invalid(error.issues[0]?.message ?? "Check the supplied fields.")
        : error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025", "P2034"].includes(error.code)
          ? conflict("The record changed. Refresh and try again.") : undefined;
      if (!expected) throw error;
      res.status(expected.status).json({ error: { message: expected.message } });
    }
  };
  return { router, route };
}
export type PortalRouter = ReturnType<typeof portalRouter>;
export const transaction = <T>(db: PrismaClient, work: (tx: Prisma.TransactionClient) => Promise<T>) => db.$transaction(work, { isolationLevel: "Serializable" });
export const audit = (tx: Prisma.TransactionClient, actorId: string, action: string, resourceType: string, resourceId: string) =>
  tx.auditLog.create({ data: { actorId, action: "ENGAGEMENT_" + action, resourceType, resourceId } });
export function profile(tx: Prisma.TransactionClient, actor: Actor) {
  return tx.studentProfile.upsert({ where: { userId: actor.id }, update: {}, create: { userId: actor.id, firstName: actor.name }, select: { id: true } });
}
export const lastMinute = () => new Date(Date.now() - 60_000);
