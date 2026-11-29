import { catalogue, findCollege } from "./fixtures";
import { predictionSchema, type PredictorService } from "./model";

export const demoService: PredictorService = {
  async catalogue(signal) {
    signal?.throwIfAborted();
    return catalogue;
  },
  async predict(values, signal) {
    signal?.throwIfAborted();
    const input = predictionSchema.parse(values);
    const category = input.authority === "MCC" ? input.category : input.stateCategory;
    const options = catalogue.options.filter(option => {
      const college = findCollege(option.collegeId);
      if (!college || option.course !== input.course || option.authority !== input.authority) return false;
      return (!input.quota || option.quota === input.quota)
        && (!input.round || option.round === input.round)
        && (category === "Not specified" || option.category === category)
        && (!input.states.length || input.states.includes(college.state as typeof input.states[number]))
        && (!input.ownership.length || input.ownership.includes(college.ownership))
        && (!input.budget || (option.tuitionPaise !== null && option.tuitionPaise <= Number(input.budget) * 100))
        && (!input.location || `${college.city} ${college.state}`.toLowerCase().includes(input.location.toLowerCase()));
    });
    return { id: crypto.randomUUID(), createdAt: new Date().toISOString(), input, optionIds: options.map(option => option.id), dataset: catalogue.version };
  },
};
