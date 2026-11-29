import { CatalogueProvider } from "./catalogue";
import { getPublishedCatalogue } from "./published";
import { EmptyState } from "@/app/ui/states";
import { Browser, Results } from "./browse";
import { Cutoffs } from "./cutoffs";
import { CollegeDetails, Compare, Choices, History, Shortlist } from "./planning";
import { PredictorLanding } from "./predictor";
import { Notice, PageHeading, ToolNav } from "./shared";
import type { Tool } from "./model";

export async function NeetWorkspace({ tool, student = false, collegeId }: { tool: Tool; student?: boolean; collegeId?: string }) {
  const catalogue = await getPublishedCatalogue();
  if (!catalogue) return <div className="site-width my-8"><EmptyState title="NEET data service unavailable">Please try again once the API is available.</EmptyState></div>;
  return <CatalogueProvider catalogue={catalogue}><div className={student ? "neet-workspace" : "site-width neet-workspace"}>
    <ToolNav current={tool} student={student}/>
    {tool === "predictor" && <PredictorLanding student={student}/>}
    {tool === "results" && <Results student={student}/>}
    {tool === "colleges" && (collegeId ? <CollegeDetails id={collegeId} student={student}/> : <><PageHeading title="Medical college explorer" description="Browse published MBBS and BDS seat options without entering an exam rank."/><Notice/><Browser student={student}/></>)}
    {tool === "cutoffs" && <Cutoffs student={student}/>}
    {tool === "compare" && <Compare student={student}/>}
    {tool === "saved" && <Shortlist student={student}/>}
    {tool === "choices" && <Choices/>}
    {tool === "history" && student && <History/>}
  </div></CatalogueProvider>;
}
