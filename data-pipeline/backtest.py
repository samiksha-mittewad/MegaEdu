"""Evaluate chronological baselines on a reviewed dataset; never publish a model."""
import argparse
import json
from collections import defaultdict
from pathlib import Path
from statistics import mean, median

WEIGHTS = {2022: .05, 2023: .10, 2024: .15, 2025: .30, 2026: .40}


def estimates(previous):
    """Input is sorted by year and strictly predates the target."""
    weighted = sum(row["closingRank"] * WEIGHTS[row["year"]] for row in previous)
    base = weighted / sum(WEIGHTS[row["year"]] for row in previous)
    last, first = previous[-1], previous[0]
    slope = (last["closingRank"] - first["closingRank"]) / (last["year"] - first["year"])
    adjustment = max(-.15 * base, min(.15 * base, slope))
    return {
        "latest": last["closingRank"],
        "median": median(row["closingRank"] for row in previous),
        "recent_weighted": base,
        "regularized_trend": base + adjustment,
    }


def evaluate(dataset):
    grouped = defaultdict(list)
    for row in dataset["cutoffs"]:
        grouped[(row["optionId"], row["rankType"])].append(row)
    errors = defaultdict(list)
    for (_, rank_type), rows in grouped.items():
        for actual in rows:
            year = actual["year"]
            previous = sorted((row for row in rows if row["year"] < year), key=lambda row: row["year"])
            if len({row["year"] for row in previous}) < 2:
                continue
            for model, estimate in estimates(previous).items():
                errors[(year, rank_type, model)].append(abs(actual["closingRank"] - estimate))
    return [
        {"year": year, "rankType": rank_type, "baseline": model, "sampleCount": len(values),
         "meanAbsoluteRankError": mean(values), "medianAbsoluteRankError": median(values)}
        for (year, rank_type, model), values in sorted(errors.items())
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("dataset", type=Path)
    args = parser.parse_args()
    dataset = json.loads(args.dataset.read_text(encoding="utf-8"))
    evaluations = evaluate(dataset)
    print(json.dumps({"datasetVersion": dataset["version"], "status": "evaluated" if evaluations else "insufficient_data",
                      "evaluations": evaluations}, indent=2))
