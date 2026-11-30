import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import type { PortalAuthorization } from "../../authorization.js";
import { portalRouter } from "./common.js";
import { mountCommunication } from "./communication.js";
import { mountPublications } from "./publication.js";

export function mountEngagement(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const office = portalRouter(app, authorize, "admin");
  const student = portalRouter(app, authorize, "student");
  const staff = portalRouter(app, authorize, "counsellor");
  mountCommunication(db, office, student, staff);
  mountPublications(app, db, office, student);
}
