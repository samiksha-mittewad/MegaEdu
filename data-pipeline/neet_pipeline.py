"""Collect official publications and aggregate explicitly normalized allotments."""
import argparse
import csv
import hashlib
import json
import re
import subprocess
import time
from collections import defaultdict
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

ARCHIVES = {
    "MCC": ["https://mcc.nic.in/archive-ug/", "https://mcc.nic.in/current-events-ug/"],
    "Maharashtra CET Cell": ["https://cetcell.mahacet.org/"],
}
HOSTS = ("mcc.nic.in", "cdn.s3waas.gov.in", "mahacet.org", "maharashtra.gov.in", "caprounds.com")
USER_AGENT = "MegaEduHistoricalArchive/1.0"
MAX_BYTES = 60_000_000
ROBOTS = {}


def validate_url(value):
    parsed = urlsplit(value)
    host = parsed.hostname or ""
    if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port or not any(
        host == domain or host.endswith("." + domain) for domain in HOSTS
    ):
        raise ValueError("URL is outside the official HTTPS allowlist")
    return parsed


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(url, document=False, check_robots=True, hops=0):
    parsed = validate_url(url)
    if check_robots:
        root = f"https://{parsed.netloc}"
        if root not in ROBOTS:
            rules = RobotFileParser(root + "/robots.txt")
            try:
                body, _, _ = request(root + "/robots.txt", check_robots=False)
                rules.parse(body.decode("utf-8", "replace").splitlines())
            except HTTPError as error:
                if error.code != 404:
                    raise
                rules.parse([])
            ROBOTS[root] = rules
        if not ROBOTS[root].can_fetch(USER_AGENT, url):
            raise ValueError("Collection disallowed by robots.txt")
    if hops >= 5:
        raise ValueError("Too many redirects")
    for attempt in range(3):
        time.sleep(1 if attempt == 0 else 2 ** attempt)
        try:
            with build_opener(NoRedirect()).open(Request(url, headers={"User-Agent": USER_AGENT}), timeout=20) as response:
                limit = MAX_BYTES if document else 8_000_000
                data = response.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("Response exceeds size limit")
                return data, response.headers.get_content_type(), url
        except HTTPError as error:
            if error.code in (301, 302, 303, 307, 308) and error.headers.get("Location"):
                return request(urljoin(url, error.headers["Location"]), document, check_robots, hops + 1)
            if error.code not in (500, 502, 503, 504) or attempt == 2:
                raise
        except URLError as error:
            if "403" in str(error.reason) or attempt == 2:
                raise


class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.link = None
        self.text = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.link = dict(attrs).get("href")
            self.text = []

    def handle_data(self, text):
        if self.link:
            self.text.append(text)

    def handle_endtag(self, tag):
        if tag == "a" and self.link:
            self.links.append((self.link, " ".join(" ".join(self.text).split())))
            self.link = None


def discover(path):
    records, errors, seen = [], [], set()

    def visit(url, authority, depth=0, parent_title=""):
        if url in seen:
            return
        seen.add(url)
        try:
            body, content_type, final = request(url)
            if content_type != "text/html":
                raise ValueError("Expected an HTML archive or publication page")
        except (OSError, ValueError) as error:
            errors.append({"url": url, "error": str(error)})
            return
        parser = Links()
        parser.feed(body.decode("utf-8", "replace"))
        for href, title in parser.links:
            target = urljoin(final, href)
            try:
                parsed = validate_url(target)
            except (ValueError, UnicodeError):
                continue
            suffix = Path(parsed.path).suffix.lower()
            text = f"{title} {parent_title} {parsed.path}"
            if re.search(r"refund|eligibility list|personal details|provisional|merit list", text, re.I):
                continue
            if not re.search(r"allotment|selection list|seat matrix|cutoff|final result|neet.?ug|medical.?ug", text, re.I):
                continue
            if suffix in (".pdf", ".csv", ".xlsx"):
                records.append({
                    "id": hashlib.sha256(target.encode()).hexdigest()[:20], "authority": authority, "title": title or parent_title,
                    "landingUrl": final, "downloadUrl": target, "admissionYear": None, "round": None,
                    "publicationDate": None, "revision": None, "supersedes": None,
                    "processingStatus": "discovered", "verificationStatus": "unreviewed",
                })
            elif depth < 1 and target != final and len(seen) < 35:
                visit(target, authority, depth + 1, title)

    for authority, archives in ARCHIVES.items():
        for url in archives:
            visit(url, authority)
    unique = {row["downloadUrl"]: row for row in records}
    write_json(path, {"documents": list(unique.values()), "failures": errors})
    print(f"{len(unique)} publication links; {len(errors)} access failures")


def write_json(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def format_of(payload, mime, url):
    suffix = Path(urlsplit(url).path).suffix.lower()
    if suffix == ".pdf" and payload.startswith(b"%PDF-") and mime in {"application/pdf", "application/octet-stream"}:
        return "pdf"
    if suffix == ".xlsx" and payload.startswith(b"PK\x03\x04") and mime in {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/octet-stream"}:
        return "xlsx"
    if suffix == ".csv" and mime in {"text/csv", "text/plain", "application/octet-stream"} and not payload.lstrip().startswith(b"<"):
        payload.decode("utf-8-sig")
        return "csv"
    raise ValueError("Unexpected file signature or content type")


def download(manifest, destination):
    data = json.loads(manifest.read_text(encoding="utf-8"))
    for row in data["documents"]:
        try:
            previous = row.get("sha256", "")
            if re.fullmatch(r"[a-f0-9]{64}", previous) and row.get("format") in {"pdf", "csv", "xlsx"}:
                cached = destination / f'{previous}.{row["format"]}'
                if cached.is_file() and hashlib.sha256(cached.read_bytes()).hexdigest() == previous:
                    continue
            body, mime, final = request(row["downloadUrl"], document=True)
            kind = format_of(body, mime, row["downloadUrl"])
            checksum = hashlib.sha256(body).hexdigest()
            destination.mkdir(parents=True, exist_ok=True)
            target = destination / f"{checksum}.{kind}"
            if not target.exists():
                target.write_bytes(body)
            row.update(sha256=checksum, format=kind, fileSize=len(body), downloadedAt=datetime.now(timezone.utc).isoformat(),
                       actualDownloadUrl=final, processingStatus="downloaded")
            row.pop("downloadError", None)
        except (OSError, ValueError) as error:
            row.update(processingStatus="failed", downloadError=str(error))
        write_json(manifest, data)


def aggregate(mapping, manifest, normalized_csv):
    """Take only reviewed final allotment ranks, without candidate identifiers."""
    sources = {row["id"]: row for row in manifest["documents"]}
    options = {row["id"]: row for row in mapping["options"]}
    groups = defaultdict(list)
    references = {}
    with normalized_csv.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        required = {"optionId", "year", "rankType", "rank", "sourceId"}
        if set(reader.fieldnames or []) != required:
            raise ValueError("Expected only the normalized aggregate input columns")
        for index, row in enumerate(reader, start=2):
            option = options.get(row["optionId"])
            source = sources.get(row["sourceId"])
            try:
                year, rank = int(row["year"]), int(row["rank"])
                if (not option or not source or source["authority"] != option["authority"] or
                    source.get("admissionYear") != year or source.get("round") != option["round"] or
                    source.get("verificationStatus") != "reviewed" or source.get("publicationStatus") != "final" or
                    not re.fullmatch(r"[a-f0-9]{64}", source.get("sha256", "")) or
                    not 2022 <= year <= 2026 or not 1 <= rank <= 2147483647 or
                    row["rankType"] not in ("AIR", "State merit rank")):
                    raise ValueError("Unreviewed source, invalid rank or unresolved cohort")
                key = (row["optionId"], year, row["rankType"])
                if key in references and references[key]["sha256"] != source["sha256"]:
                    raise ValueError("Conflicting source revisions for one cohort")
                references[key] = source
                groups[key].append(rank)
            except (TypeError, ValueError) as error:
                raise ValueError(f"Line {index}: {error}") from error
    if not groups:
        raise ValueError("No validated allotment ranks")
    cutoffs = []
    for (option, year, rank_type), ranks in sorted(groups.items()):
        source = references[(option, year, rank_type)]
        url = source.get("actualDownloadUrl") or source["downloadUrl"]
        validate_url(url)
        cutoffs.append({"optionId": option, "year": year, "rankType": rank_type, "openingRank": min(ranks),
                        "closingRank": max(ranks), "sourceUrl": url, "sourceSha256": source["sha256"]})
    included = {row["optionId"] for row in cutoffs}
    selected = [row for row in mapping["options"] if row["id"] in included]
    college_ids = {row["collegeId"] for row in selected}
    return {"version": mapping["version"], "colleges": [row for row in mapping["colleges"] if row["id"] in college_ids],
            "options": selected, "cutoffs": cutoffs}


def register_manual(manifest, file, url, authority, year, round_name):
    validate_url(url)
    if file.stat().st_size > MAX_BYTES:
        raise ValueError("File exceeds size limit")
    payload = file.read_bytes()
    mime = {".pdf":"application/pdf", ".csv":"text/csv", ".xlsx":"application/octet-stream"}.get(file.suffix.lower(), "")
    kind = format_of(payload, mime, "https://mcc.nic.in/manual" + file.suffix.lower())
    digest = hashlib.sha256(payload).hexdigest()
    data = json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else {"documents": [], "failures": []}
    if any(row.get("sha256") == digest for row in data["documents"]):
        raise ValueError("This exact document is already in the manifest")
    data["documents"].append({
        "id": digest[:20], "authority": authority, "title": file.name, "downloadUrl": url,
        "admissionYear": year, "round": round_name, "sha256": digest, "format": kind,
        "fileSize": len(payload), "processingStatus": "manually_registered", "verificationStatus": "unreviewed",
    })
    write_json(manifest, data)
    print(f"Registered {digest[:20]} for independent review")


def extract_pdf(file, output):
    if file.stat().st_size > MAX_BYTES:
        raise ValueError("PDF exceeds size limit")
    with file.open("rb") as stream:
        if stream.read(5) != b"%PDF-":
            raise ValueError("Invalid PDF signature")
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".tmp")
    try:
        subprocess.run(["pdftotext", "-layout", str(file.resolve()), str(temporary.resolve())], check=True, timeout=45)
        if not temporary.read_text(encoding="utf-8").strip():
            raise ValueError("No extractable text; review a private OCR workflow for this document")
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    search = sub.add_parser("discover")
    search.add_argument("manifest", type=Path)
    fetch = sub.add_parser("download")
    fetch.add_argument("manifest", type=Path)
    fetch.add_argument("destination", type=Path)
    derive = sub.add_parser("aggregate")
    for field in ("mapping", "manifest", "allotments", "output"):
        derive.add_argument(field, type=Path)
    manual = sub.add_parser("register")
    manual.add_argument("manifest", type=Path)
    manual.add_argument("file", type=Path)
    manual.add_argument("url")
    manual.add_argument("--authority", choices=ARCHIVES, required=True)
    manual.add_argument("--year", choices=range(2022, 2027), type=int, required=True)
    manual.add_argument("--round", required=True)
    extract = sub.add_parser("extract-pdf")
    extract.add_argument("file", type=Path)
    extract.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.command == "discover":
        discover(args.manifest)
    elif args.command == "download":
        download(args.manifest, args.destination)
    elif args.command == "register":
        register_manual(args.manifest, args.file, args.url, args.authority, args.year, args.round)
    elif args.command == "extract-pdf":
        extract_pdf(args.file, args.output)
    else:
        write_json(args.output, aggregate(json.loads(args.mapping.read_text()), json.loads(args.manifest.read_text()), args.allotments))


if __name__ == "__main__":
    main()
