import { NeetWorkspace } from "@/features/neet/workspace";

export const metadata = { title: "Medical college profile | MEGA’S Education" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <NeetWorkspace tool="colleges" collegeId={(await params).slug}/>;
}
