# NEET data pipeline

From the repository root, use Python 3.11+ and Poppler `pdftotext` for text extraction. Keep documents and intermediate output under the ignored `data-pipeline/data` path.

```sh
python3 data-pipeline/neet_pipeline.py discover data-pipeline/data/manifest.json
python3 data-pipeline/neet_pipeline.py download data-pipeline/data/manifest.json data-pipeline/data/raw
python3 data-pipeline/neet_pipeline.py extract-pdf data-pipeline/data/raw/final.pdf data-pipeline/data/layout.txt
python3 data-pipeline/neet_pipeline.py aggregate data-pipeline/data/mapping.json data-pipeline/data/manifest.json data-pipeline/data/allotments.csv data-pipeline/data/staged.json
python3 data-pipeline/backtest.py data-pipeline/data/staged.json
```

For a manually obtained official file, register it with its actual official download URL and explicit admission cycle. The tool records a local checksum and leaves review pending.

```sh
python3 data-pipeline/neet_pipeline.py register data-pipeline/data/manifest.json data-pipeline/data/raw/final.pdf "$OFFICIAL_DOWNLOAD_URL" --authority MCC --year 2025 --round "Round 1"
```

Confirm final status, source, checksums and revisions before setting the manifest's `publicationStatus` to `final` and `verificationStatus` to `reviewed`. Normalize the layout or spreadsheet manually to the exact columns `optionId,year,rankType,rank,sourceId`. Use the allotted seat category when assigning option IDs. Exclude identifiable candidate fields, non-allotments, superseded records and ambiguous statuses. The mapping JSON contains `version`, `colleges` and `options` matching the backend schema. Reconcile counts and compare aggregate cutoff values against official publications, then stage the JSON via the admin UI. Authority-specific extraction and OCR need actual sample files and validation.
