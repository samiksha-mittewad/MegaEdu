import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import type { PortalAuthorization } from "../../authorization.js";
import { portalRouter } from "./common.js";
import { mountCommunities } from "./community.js";
import { mountCommunication } from "./communication.js";
import { mountPublications } from "./publication.js";

export function mountEngagement(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const office = portalRouter(app, authorize, "admin");
  const student = portalRouter(app, authorize, "student");
  const staff = portalRouter(app, authorize, "counsellor");
  mountCommunities(app, db, office, student);
  mountCommunication(db, office, student, staff);
  mountPublications(app, db, office, student);
  office.router.get("/metrics", office.route(async (_req, res, actor) => {
    const [communities, members, moderation, events, tickets] = await db.$transaction([
      db.community.count({ where: { active: true } }),
      db.communityMembership.count({ where: { state: "ACTIVE", community: { active: true } } }),
      db.communityReport.count({ where: { state: "OPEN" } }),
      db.eventRegistration.count({ where: { cancelledAt: null, publication: { withdrawnAt: null, endsAt: { gt: new Date() } } } }),
      db.helpTicket.count({ where: { state: { notIn: ["RESOLVED", "CLOSED"] },
        category: actor.role === "SUPER_ADMIN" ? undefined : { notIn: ["PAYMENT", "RECEIPT", "REFUND", "PRIVACY", "SAFETY"] } } }),
    ]);
    res.json({ communities, members, moderation, events, tickets });
  }));
}
