import { toCutoff, type PublishedCutoff } from "./catalogue-contract";
import type { PredictionInput, PredictionSession } from "./model";

type ResponseData = {
  datasetVersion: string | null;
  limitation: string | null;
  total: number;
  items: { option:{id:string}; explanation:string; actualClosingRank:number|null; classification: "Within published closing rank" | "Above published closing rank" | "Insufficient Data"; records:PublishedCutoff[] }[];
};
export function predictionPayload(input: PredictionInput) {
  const category = input.authority === "MCC" ? input.category : input.stateCategory;
  return {
    year:Number(input.year), rank:Number(input.air), rankType:"AIR",
    authority:input.authority, course:input.course, quota:input.quota || undefined, round:input.round || undefined,
    category:category === "Not specified" ? undefined : category, states:input.states, ownership:input.ownership,
    budgetPaise:input.budget ? Number(input.budget)*100 : undefined, location:input.location || undefined,
  };
}
export async function predictPublished(input: PredictionInput, signal?: AbortSignal): Promise<PredictionSession> {
  const response = await fetch("/api/v1/neet/predict", {
    method:"POST", signal, headers:{"Content-Type":"application/json"}, body:JSON.stringify(predictionPayload(input)),
  });
  if (!response.ok) throw new Error("The published predictor could not be reached.");
  const { data } = await response.json() as {data:ResponseData};
  return {
    id:crypto.randomUUID(), createdAt:new Date().toISOString(), input, dataset:data.datasetVersion ?? "", limitation:data.limitation, total:data.total,
    optionIds:data.items.map(item=>item.option.id),
    historicalMatches:Object.fromEntries(data.items.map(item=>[item.option.id,{
      classification:item.classification, referenceClosingAir:item.actualClosingRank, records:item.records.map(toCutoff), explanation:item.explanation,
    }])),
  };
}
