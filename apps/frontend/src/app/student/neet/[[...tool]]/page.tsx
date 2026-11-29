import { notFound } from "next/navigation";
import { PortalDashboard } from "@/app/portal-dashboard";
import { findCollege } from "@/features/neet/fixtures";
import { routes, type Tool } from "@/features/neet/model";
import { NeetWorkspace } from "@/features/neet/workspace";

export const metadata = { title: "NEET UG Planning | Student Portal" };

export default async function Page({ params }: { params: Promise<{ tool?: string[] }> }) {
  const [tool = "predictor", collegeId, ...extra] = (await params).tool ?? [];
  if (!Object.hasOwn(routes, tool) || extra.length || (collegeId && (tool !== "colleges" || !findCollege(collegeId)))) notFound();
  return <PortalDashboard portal="student" neet={<NeetWorkspace student tool={tool as Tool} collegeId={collegeId}/>}/>;
}
