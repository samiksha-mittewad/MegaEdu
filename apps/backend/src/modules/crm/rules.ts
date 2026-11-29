import { z } from "zod";

export const leadStages = ["NEW","CONTACTED","COUNSELLING","QUALIFIED","LOST"] as const;
export const applicationStages = ["EXPLORING","SUBMITTED","OFFERED","CONFIRMED","WITHDRAWN"] as const;
const leadNext: Record<string, readonly string[]> = {
  NEW:["CONTACTED","LOST"], CONTACTED:["COUNSELLING","QUALIFIED","LOST"],
  COUNSELLING:["QUALIFIED","LOST"], QUALIFIED:["COUNSELLING","LOST"], LOST:["CONTACTED"],
};
const applicationNext: Record<string, readonly string[]> = {
  EXPLORING:["SUBMITTED","WITHDRAWN"], SUBMITTED:["OFFERED","WITHDRAWN"],
  OFFERED:["CONFIRMED","WITHDRAWN"], CONFIRMED:["WITHDRAWN"], WITHDRAWN:[],
};
export function canMove(kind:"lead"|"application", from:string, to:string) {
  return (kind === "lead" ? leadNext : applicationNext)[from]?.includes(to) ?? false;
}
export const id = z.string().min(1).max(100);
export const label = z.string().trim().min(1).max(160);
export const notes = z.string().trim().max(3000);
export const date = z.iso.datetime({offset:true}).transform(value=>new Date(value));
export const contact = z.object({
  name:label, phone:z.string().trim().regex(/^[+0-9 ()-]{8,20}$/),
  email:z.email().transform(value=>value.toLowerCase()).optional(), exam:label.optional(), message:notes.optional(),
}).strict();
export const query = z.object({
  q:z.string().trim().max(100).default(""), status:z.string().max(60).optional(),
  page:z.coerce.number().int().min(1).max(10000).default(1),
});
export const application = z.object({
  studentId:id,collegeId:id,courseId:id,cycle:z.number().int().min(2000).max(2100),notes:notes.optional(),
}).strict();
