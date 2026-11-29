import { notFound } from "next/navigation";
import { catalogue, findCollege } from "@/features/neet/fixtures";
import { NeetWorkspace } from "@/features/neet/workspace";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return catalogue.colleges.map(college => ({ slug: college.id }));
}

export async function generateMetadata({ params }: Props) {
  const college = findCollege((await params).slug);
  return { title: college ? college.name + " · Demo | MEGA’S Education" : "College not found" };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!findCollege(slug)) notFound();
  return <NeetWorkspace tool="colleges" collegeId={slug}/>;
}
