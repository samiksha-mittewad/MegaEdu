import type { Prisma, PrismaClient } from "@prisma/client";
import type { Express } from "express";
import { z } from "zod";
import { audit, body, communityText, conflict, id, invalid, lastMinute, limited, link, missing, page, profile, slug, title, transaction, type PortalRouter } from "./common.js";

const policies = ["OPEN", "APPROVAL", "INVITE"] as const;
const summary = { id: true, name: true, slug: true, description: true, category: true, guidelines: true, accessLevel: true, active: true, discovery: true, admissionYear: true } as const;
const feed = { id: true, title: true, content: true, kind: true, pinned: true, publishedAt: true } as const;
const plain = body.refine(communityText, "Do not share contact details or links in discussions. Ask a moderator to share an approved resource.");

export function communityEligibility(community: { requiredPlanId: string | null; admissionYear: number | null }): Prisma.StudentProfileWhereInput {
  const now = new Date();
  return {
    portalDraft: community.admissionYear ? { path: ["admissionYear"], equals: String(community.admissionYear) } : undefined,
    plans: community.requiredPlanId ? { some: { planId: community.requiredPlanId, packageVersionId: { not: null }, enrolmentStatus: "ACTIVE",
      startsAt: { lte: now }, OR: [{ validityEndsAt: null }, { validityEndsAt: { gte: now } }] } } : undefined,
  };
}
async function membership(tx: Prisma.TransactionClient, communityId: string, studentId: string) {
  const group = await tx.community.findFirst({ where: { id: communityId, active: true } });
  if (!group || !await tx.communityMembership.findFirst({
    where: { communityId, studentId, state: "ACTIVE", student: communityEligibility(group) }, select: { id: true },
  })) throw missing();
  return group;
}

export function mountCommunities(app: Express, db: PrismaClient, office: PortalRouter, student: PortalRouter) {
  app.get("/api/v1/public/communities", async (_req, res) => {
    res.json(await db.community.findMany({ where: { active: true, discovery: true, accessLevel: { not: "INVITE" } },
      select: { slug: true, name: true, description: true, category: true }, orderBy: { name: "asc" }, take: 50 }));
  });
  office.router.get("/communities", office.route(async (_req, res) => {
    res.json(await db.community.findMany({ select: { ...summary, requiredPlanId: true }, orderBy: { name: "asc" }, take: 100 }));
  }));
  office.router.put("/communities", office.route(async (req, res, actor) => {
    const { slug: key, ...data } = z.object({ slug, name: title, description: plain, guidelines: body, category: title,
      accessLevel: z.enum(policies), active: z.boolean(), discovery: z.boolean(), admissionYear: z.number().int().min(2000).max(2100).nullable(),
      requiredPlanId: id.nullable() }).strict().parse(req.body);
    const row = await transaction(db, async tx => {
      if (data.requiredPlanId && !await tx.counsellingPlan.findUnique({ where: { id: data.requiredPlanId } })) throw missing();
      const result = await tx.community.upsert({ where: { slug: key }, create: { slug: key, ...data }, update: data, select: { id: true } });
      await audit(tx, actor.id, "COMMUNITY_UPDATED", "Community", result.id);
      return result;
    });
    res.json(row);
  }));
  office.router.get("/communities/:id/members", office.route(async (req, res) => {
    const current = page.parse(req.query.page);
    res.json(await db.communityMembership.findMany({ where: { communityId: id.parse(req.params.id) },
      select: { id: true, state: true, studentId: true, student: { select: { firstName: true, lastName: true } }, updatedAt: true },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (current - 1) * 30, take: 30 }));
  }));
  office.router.put("/communities/:id/members", office.route(async (req, res, actor) => {
    const communityId = id.parse(req.params.id);
    const input = z.object({ studentId: id, state: z.enum(["ACTIVE", "INVITED", "REJECTED", "SUSPENDED", "LEFT"]) }).strict().parse(req.body);
    await transaction(db, async tx => {
      const group = await tx.community.findUnique({ where: { id: communityId } });
      if (!group || !await tx.studentProfile.findFirst({ where: { id: input.studentId,
        ...(input.state === "ACTIVE" || input.state === "INVITED" ? communityEligibility(group) : {}) } })) throw missing();
      if (input.state === "ACTIVE" && !await tx.communityMembership.findFirst({
        where: { communityId, studentId: input.studentId, state: { in: ["PENDING", "ACTIVE"] } },
      })) throw conflict("Invite this student or wait for their acknowledged request before approving membership.");
      const link = await tx.communityMembership.upsert({ where: { communityId_studentId: { communityId, studentId: input.studentId } },
        create: { communityId, ...input }, update: { state: input.state }, select: { id: true } });
      await audit(tx, actor.id, "MEMBERSHIP_" + input.state, "CommunityMembership", link.id);
    });
    res.sendStatus(204);
  }));
  student.router.get("/communities", student.route(async (_req, res, actor) => {
    const studentId = (await profile(db, actor)).id;
    const groups = await db.community.findMany({ where: { active: true, OR: [
      { accessLevel: { not: "INVITE" } }, { memberships: { some: { studentId, state: { in: ["INVITED", "ACTIVE"] } } } },
    ] }, orderBy: { name: "asc" }, take: 100, select: { ...summary, requiredPlanId: true, memberships: { where: { studentId }, select: { state: true } } } });
    const result = await Promise.all(groups.map(async ({ requiredPlanId, memberships, ...group }) => ({
      ...group, eligible: Boolean(await db.studentProfile.findFirst({ where: { id: studentId, ...communityEligibility({ requiredPlanId, admissionYear: group.admissionYear }) }, select: { id: true } })),
      membership: memberships[0]?.state ?? null,
    })));
    res.json(result);
  }));
  student.router.put("/communities/:id/membership", student.route(async (req, res, actor) => {
    const communityId = id.parse(req.params.id);
    const { join, acknowledged } = z.object({ join: z.boolean(), acknowledged: z.boolean().default(false) }).strict().parse(req.body);
    const state = await transaction(db, async tx => {
      const studentId = (await profile(tx, actor)).id;
      const group = await tx.community.findFirst({ where: { id: communityId, active: true } });
      if (!group) throw missing();
      const where = { communityId_studentId: { communityId, studentId } };
      const existing = await tx.communityMembership.findUnique({ where });
      if (["SUSPENDED", "REJECTED"].includes(existing?.state ?? "")) throw conflict("Contact support about this membership.");
      if (group.accessLevel === "INVITE" && !["INVITED", "ACTIVE"].includes(existing?.state ?? "")) throw missing();
      if (join && (!acknowledged || !await tx.studentProfile.findFirst({ where: { id: studentId, ...communityEligibility(group) } }))) {
        throw invalid("Confirm the guidelines and check membership eligibility.");
      }
      const state = !join ? "LEFT" : existing?.state === "INVITED" || existing?.state === "ACTIVE" || group.accessLevel === "OPEN" ? "ACTIVE" : "PENDING";
      const row = await tx.communityMembership.upsert({ where, create: { communityId, studentId, state }, update: { state } });
      if (state !== existing?.state) await audit(tx, actor.id, "MEMBERSHIP_" + state, "CommunityMembership", row.id);
      return state;
    });
    res.json({ state });
  }));
  student.router.get("/communities/:id/posts", student.route(async (req, res, actor) => {
    const communityId = id.parse(req.params.id);
    const input = z.object({ page, q: z.string().trim().max(100).default(""), accepted: z.enum(["yes", "no"]).default("no") }).parse(req.query);
    const studentId = (await profile(db, actor)).id;
    const rows = await db.$transaction(async tx => {
      await membership(tx, communityId, studentId);
      return tx.communityPost.findMany({ where: { communityId, moderationState: "APPROVED",
        comments: input.accepted === "yes" ? { some: { accepted: true, state: "APPROVED" } } : undefined,
        title: input.q ? { contains: input.q, mode: "insensitive" } : undefined },
        select: { ...feed, authorId: true, comments: { where: { state: "APPROVED", OR: [{ parentId: null }, { parent: { state: "APPROVED" } }] },
          select: { id: true, body: true, role: true, authorId: true, parentId: true, accepted: true, createdAt: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 50 } },
        orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }, { id: "desc" }], skip: (input.page - 1) * 20, take: 20,
      });
    }, { isolationLevel: "RepeatableRead" });
    res.json(rows.map(({ authorId, comments, ...row }) => ({ ...row, mine: authorId === actor.id,
      comments: comments.map(({ authorId: commentAuthor, ...comment }) => ({ ...comment, mine: commentAuthor === actor.id })) })));
  }));
  student.router.post("/communities/:id/posts", student.route(async (req, res, actor) => {
    const communityId = id.parse(req.params.id);
    const input = z.object({ requestKey: z.uuid(), title: title.refine(communityText), content: plain, kind: z.enum(["DISCUSSION", "QUESTION"]) }).strict().parse(req.body);
    const row = await transaction(db, async tx => {
      await membership(tx, communityId, (await profile(tx, actor)).id);
      const prior = await tx.communityPost.findUnique({ where: { requestKey: input.requestKey } });
      if (prior) {
        if (prior.authorId !== actor.id || prior.communityId !== communityId || prior.title !== input.title || prior.content !== input.content || prior.kind !== input.kind) throw conflict("This submission key is already used.");
        return { id: prior.id };
      }
      if (await tx.communityPost.count({ where: { authorId: actor.id, publishedAt: { gte: lastMinute() } } }) >= 4) throw limited();
      return tx.communityPost.create({ data: { ...input, authorId: actor.id, communityId, moderationState: "PENDING" }, select: { id: true } });
    });
    res.status(201).json(row);
  }));
  student.router.get("/posts/mine", student.route(async (_req, res, actor) => {
    res.json(await db.communityPost.findMany({ where: { authorId: actor.id, moderationState: { not: null } },
      select: { ...feed, moderationState: true }, orderBy: { publishedAt: "desc" }, take: 50 }));
  }));
  office.router.get("/moderation", office.route(async (req, res) => {
    const p = page.parse(req.query.page);
    const [posts, comments, reports] = await db.$transaction([
      db.communityPost.findMany({ where: { moderationState: "PENDING" }, select: { ...feed, community: { select: { name: true } } },
        skip: (p - 1) * 30, take: 30, orderBy: { publishedAt: "asc" } }),
      db.communityComment.findMany({ where: { state: "PENDING", post: { moderationState: "APPROVED" } },
        select: { id: true, body: true, post: { select: { id: true, title: true } } }, skip: (p - 1) * 30, take: 30, orderBy: { createdAt: "asc" } }),
      db.communityReport.findMany({ where: { state: "OPEN" }, select: { id: true, reason: true, post: { select: { id: true, title: true, content: true } },
        comment: { select: { id: true, body: true } } }, skip: (p - 1) * 30, take: 30, orderBy: { createdAt: "asc" } }),
    ]);
    res.json({ posts, comments, reports });
  }));
  office.router.patch("/moderation/:kind/:id", office.route(async (req, res, actor) => {
    const { kind, id: key } = z.object({ kind: z.enum(["post", "comment", "report"]), id }).parse(req.params);
    const { action } = z.object({ action: z.enum(["approve", "hide", "pin", "unpin", "dismiss", "remove"]) }).strict().parse(req.body);
    const state = action === "approve" ? "APPROVED" : "HIDDEN";
    await transaction(db, async tx => {
      if (kind === "post" && ["approve", "hide", "pin", "unpin"].includes(action)) {
        const row = await tx.communityPost.findFirst({ where: { id: key, moderationState: { in: ["PENDING", "APPROVED", "HIDDEN"] } }, select: { moderationState: true } });
        if (!row) throw missing();
        await tx.communityPost.update({ where: { id: key }, data: action === "pin" || action === "unpin"
          ? { pinned: action === "pin" } : { moderationState: state, publishedAt: action === "approve" && row.moderationState !== "APPROVED" ? new Date() : undefined } });
      } else if (kind === "comment" && ["approve", "hide"].includes(action)) {
        const changed = await tx.communityComment.updateMany({ where: { id: key, state: { in: ["PENDING", "APPROVED", "HIDDEN"] } }, data: { state } });
        if (!changed.count) throw missing();
      } else if (kind === "report" && ["dismiss", "remove"].includes(action)) {
        const row = await tx.communityReport.findFirst({ where: { id: key, state: "OPEN" } });
        if (!row) throw missing();
        if (action === "remove") {
          if (row.commentId) await tx.communityComment.update({ where: { id: row.commentId }, data: { state: "HIDDEN" } });
          else await tx.communityPost.update({ where: { id: row.postId }, data: { moderationState: "HIDDEN" } });
        }
        await tx.communityReport.update({ where: { id: key }, data: { state: "RESOLVED" } });
      } else throw invalid("Choose a valid moderation action.");
      await audit(tx, actor.id, "MODERATION_" + action.toUpperCase(), kind, key);
    });
    res.sendStatus(204);
  }));
  office.router.get("/questions", office.route(async (req, res) => {
    const p = page.parse(req.query.page);
    res.json(await db.communityPost.findMany({ where: { kind: "QUESTION", moderationState: "APPROVED", community: { active: true } },
      select: { ...feed, community: { select: { name: true } }, _count: { select: { comments: { where: { role: "ADMIN", state: "APPROVED" } } } } },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }], skip: (p - 1) * 25, take: 25 }));
  }));
  office.router.post("/posts/:id/answer", office.route(async (req, res, actor) => {
    const postId = id.parse(req.params.id);
    const input = z.object({ body: plain, source: link.optional() }).strict().parse(req.body);
    const result = await transaction(db, async tx => {
      if (!await tx.communityPost.findFirst({ where: { id: postId, kind: "QUESTION", moderationState: "APPROVED", community: { active: true } } })) throw missing();
      const row = await tx.communityComment.create({ data: { postId, authorId: actor.id, role: "ADMIN", body: input.source ? input.body + "\n\nSource: " + input.source : input.body,
        state: "APPROVED" }, select: { id: true } });
      await audit(tx, actor.id, "COMMUNITY_ANSWER_PUBLISHED", "CommunityPost", postId);
      return row;
    });
    res.status(201).json(result);
  }));
  student.router.post("/posts/:id/comments", student.route(async (req, res, actor) => {
    const postId = id.parse(req.params.id);
    const input = z.object({ body: plain, parentId: id.optional() }).strict().parse(req.body);
    const row = await transaction(db, async tx => {
      const post = await tx.communityPost.findFirst({ where: { id: postId, moderationState: "APPROVED" }, select: { communityId: true } });
      if (!post) throw missing();
      await membership(tx, post.communityId, (await profile(tx, actor)).id);
      if (input.parentId && !await tx.communityComment.findFirst({ where: { id: input.parentId, postId, parentId: null, state: "APPROVED" } })) throw missing();
      if (await tx.communityComment.count({ where: { authorId: actor.id, createdAt: { gte: lastMinute() } } }) >= 8) throw limited();
      const duplicate = await tx.communityComment.findFirst({ where: { postId, authorId: actor.id, parentId: input.parentId ?? null,
        body: input.body, createdAt: { gte: lastMinute() } }, select: { id: true } });
      return duplicate ?? await tx.communityComment.create({ data: { ...input, postId, authorId: actor.id, role: "STUDENT" }, select: { id: true } });
    });
    res.status(201).json(row);
  }));
  student.router.patch("/comments/:id", student.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const input = z.discriminatedUnion("action", [z.object({ action: z.literal("edit"), body: plain }).strict(),
      z.object({ action: z.literal("withdraw") }).strict()]).parse(req.body);
    await transaction(db, async tx => {
      const comment = await tx.communityComment.findFirst({ where: { id: key, authorId: actor.id, role: "STUDENT",
        state: { in: ["PENDING", "APPROVED"] } }, select: { post: { select: { communityId: true } } } });
      if (!comment) throw missing();
      if (input.action === "edit") await membership(tx, comment.post.communityId, (await profile(tx, actor)).id);
      await tx.communityComment.update({ where: { id: key }, data: input.action === "edit" ? { body: input.body, state: "PENDING" } : { state: "WITHDRAWN" } });
      await audit(tx, actor.id, "COMMENT_" + input.action.toUpperCase(), "CommunityComment", key);
    });
    res.sendStatus(204);
  }));
  student.router.post("/posts/:id/report", student.route(async (req, res, actor) => {
    const postId = id.parse(req.params.id);
    const input = z.object({ commentId: id.optional(), reason: z.enum(["PRIVACY", "HARASSMENT", "SPAM", "MISINFORMATION", "OTHER"]) }).strict().parse(req.body);
    await transaction(db, async tx => {
      const post = await tx.communityPost.findFirst({ where: { id: postId, moderationState: "APPROVED" }, select: { communityId: true } });
      if (!post) throw missing();
      await membership(tx, post.communityId, (await profile(tx, actor)).id);
      if (input.commentId && !await tx.communityComment.findFirst({ where: { id: input.commentId, postId, state: "APPROVED" } })) throw missing();
      if (await tx.communityReport.count({ where: { reporterId: actor.id, createdAt: { gte: lastMinute() } } }) >= 8) throw limited();
      const fingerprint = JSON.stringify([actor.id, postId, input.commentId ?? null]);
      await tx.communityReport.upsert({ where: { fingerprint }, update: {}, create: { ...input, postId, reporterId: actor.id, fingerprint } });
    });
    res.sendStatus(204);
  }));
  student.router.patch("/posts/:id/:action", student.route(async (req, res, actor) => {
    const { id: postId, action } = z.object({ id, action: z.enum(["accept", "withdraw"]) }).parse(req.params);
    await transaction(db, async tx => {
      const post = await tx.communityPost.findFirst({ where: { id: postId, authorId: actor.id, moderationState: { in: ["PENDING", "APPROVED"] } } });
      if (!post) throw missing();
      if (action === "withdraw") {
        await tx.communityPost.update({ where: { id: postId }, data: { moderationState: "WITHDRAWN" } });
      } else {
        await membership(tx, post.communityId, (await profile(tx, actor)).id);
        const commentId = id.parse(req.body?.commentId);
        if (post.kind !== "QUESTION" || post.moderationState !== "APPROVED" || !await tx.communityComment.findFirst({
          where: { id: commentId, postId, role: "ADMIN", state: "APPROVED" },
        })) throw missing();
        await tx.communityComment.updateMany({ where: { postId, accepted: true }, data: { accepted: false } });
        await tx.communityComment.update({ where: { id: commentId }, data: { accepted: true } });
      }
      await audit(tx, actor.id, "COMMUNITY_" + action.toUpperCase(), "CommunityPost", postId);
    });
    res.sendStatus(204);
  }));
}
