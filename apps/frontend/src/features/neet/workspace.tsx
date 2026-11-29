import { Browser, Results } from "./browse";
import { Cutoffs } from "./cutoffs";
import { CollegeDetails, Compare, Choices, History, Shortlist } from "./planning";
import { PredictorLanding } from "./predictor";
import { Notice, PageHeading, ToolNav } from "./shared";
import type { Tool } from "./model";

export function NeetWorkspace({ tool, student = false, collegeId }: { tool: Tool; student?: boolean; collegeId?: string }) {
  return <div className={student ? "neet-workspace" : "site-width neet-workspace"}>
    <ToolNav current={tool} student={student}/>
    {tool === "predictor" && <PredictorLanding student={student}/>}
    {tool === "results" && <Results student={student}/>}
    {tool === "colleges" && (collegeId ? <CollegeDetails id={collegeId} student={student}/> : <><PageHeading title="Medical college explorer" description="Browse demo MBBS and BDS seat options without entering an exam rank."/><Notice/><Browser student={student}/></>)}
    {tool === "cutoffs" && <Cutoffs student={student}/>}
    {tool === "compare" && <Compare student={student}/>}
    {tool === "saved" && <Shortlist student={student}/>}
    {tool === "choices" && <Choices/>}
    {tool === "history" && student && <History/>}
  </div>;
}
