import tempfile
import unittest
from pathlib import Path
from backtest import evaluate
from neet_pipeline import aggregate, validate_url


class PipelineTest(unittest.TestCase):
    def test_source_allowlist(self):
        validate_url("https://mcc.nic.in/archive-ug/")
        for value in ("http://mcc.nic.in/", "https://mcc.nic.in.example.test/", "https://user@mcc.nic.in/"):
            with self.assertRaises(ValueError):
                validate_url(value)

    def test_aggregation_keeps_rank_types_separate_and_requires_review(self):
        mapping = {"version": "test", "colleges": [], "options": [{"id":"a", "collegeId":"qa", "authority":"MCC", "round":"Round 1"}]}
        source = {"id":"source", "authority":"MCC", "round":"Round 1", "admissionYear":2024, "downloadUrl":"https://mcc.nic.in/test.pdf",
                  "sha256":"a"*64, "verificationStatus":"reviewed", "publicationStatus":"final"}
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / "allotments.csv"
            file.write_text("optionId,year,rankType,rank,sourceId\na,2024,AIR,100,source\na,2024,AIR,200,source\na,2024,State merit rank,7,source\n")
            rows = aggregate(mapping, {"documents":[source]}, file)["cutoffs"]
            self.assertEqual([(row["openingRank"],row["closingRank"]) for row in rows], [(100,200),(7,7)])
            source["verificationStatus"] = "unreviewed"
            with self.assertRaises(ValueError):
                aggregate(mapping, {"documents":[source]}, file)

    def test_evaluation_does_not_leak_target_year(self):
        records = [{"optionId":"a", "year":year, "rankType":"AIR", "closingRank":rank} for year, rank in [(2022,100),(2023,200),(2024,1000)]]
        evaluation = evaluate({"cutoffs": records})
        self.assertEqual({row["year"] for row in evaluation}, {2024})
        latest = next(row for row in evaluation if row["baseline"] == "latest")
        self.assertEqual(latest["meanAbsoluteRankError"],800)
