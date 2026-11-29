import { catalogue, demoCatalogue, officialMode } from "./fixtures";
import { matchHistoricalAir } from "./historical";
import { predictionSchema, type Catalogue, type Cutoff, type PredictorService } from "./model";

function createService(catalogue: Catalogue, useHistorical: boolean): PredictorService {
  const colleges = new Map(catalogue.colleges.map(college => [college.id, college]));
  const cutoffs = new Map<string, Cutoff[]>();
  for (const record of catalogue.cutoffs) {
    const group = cutoffs.get(record.optionId);
    if (group) group.push(record);
    else cutoffs.set(record.optionId, [record]);
  }
  return {
    async catalogue(signal) {
      signal?.throwIfAborted();
      return catalogue;
    },
    async predict(values, signal) {
      signal?.throwIfAborted();
      const input = predictionSchema.parse(values);
      const category = input.authority === "MCC" ? input.category : input.stateCategory;
      const options = catalogue.options.filter(option => {
        const college = colleges.get(option.collegeId);
        if (!college || option.course !== input.course || option.authority !== input.authority) return false;
        return (!input.quota || option.quota === input.quota)
          && (!input.round || option.round === input.round)
          && (category === "Not specified" || option.category === category)
          && (!input.states.length || input.states.includes(college.state as typeof input.states[number]))
          && (!input.ownership.length || input.ownership.includes(college.ownership))
          && (!input.budget || (option.tuitionPaise !== null && option.tuitionPaise <= Number(input.budget) * 100))
          && (!input.location || `${college.city} ${college.state}`.toLowerCase().includes(input.location.toLowerCase()));
      });
      const historicalMatches = useHistorical ? Object.fromEntries(options.map(option => [
        option.id, matchHistoricalAir(cutoffs.get(option.id) ?? [], option.id, Number(input.air), Number(input.year)),
      ])) : undefined;
      return { historicalMatches, id: crypto.randomUUID(), createdAt: new Date().toISOString(), input, optionIds: options.map(option => option.id), dataset: catalogue.version };
    },
  };
}

export const predictorService = createService(catalogue, officialMode);
export const demoService = createService(demoCatalogue, false);
