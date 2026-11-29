#!/usr/bin/env python3
"""Inventory reading coverage; optionally compare excerpts with school HTML.

A textual match is NOT approval of the passage, locator, work, relevance,
edition or copyright. A mismatch or unreachable page requires manual review.
No text is changed and no source pages are copied into the report.
"""
import argparse
import json
import re
import time
import unicodedata
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler

ROOT = Path(__file__).resolve().parents[1]
BANK = ROOT / "question-bank-v3"

def allowed(url):
    u = urlsplit(url)
    return (u.scheme == "https" and u.netloc in {"ebooks.edu.gr", "www.ebooks.edu.gr", "dev.old.ebooks.edu.gr"}
            and (u.path.startswith("/ebooks/v/html/8547/2700/") or u.path.startswith("/modules/ebook/show.php/DSGL-A111/")))

class SafeRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise ValueError("Unexpected redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

class Text(HTMLParser):
    BLOCKS = {"p","div","br","li","tr","td","h1","h2","h3","h4","section","article"}
    SKIP = {"script","style","noscript","nav","select","option","head"}
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0
    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        if not self.skip and tag in self.BLOCKS:
            self.parts.append(" ")
    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skip:
            self.skip -= 1
        if not self.skip and tag in self.BLOCKS:
            self.parts.append(" ")
    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)

def normalize(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", text)).strip()

def fetch(url, timeout):
    if not allowed(url):
        raise ValueError("Outside allowed school URLs")
    req = Request(url, headers={"User-Agent": "LibraryEscape-source-audit/1.0"})
    with build_opener(SafeRedirect()).open(req, timeout=timeout) as response:
        if not allowed(response.geturl()) or response.headers.get_content_type() != "text/html":
            raise ValueError("Unexpected response type or URL")
        raw = response.read(4_000_001)
        if len(raw) > 4_000_000:
            raise ValueError("Source exceeds size limit")
        charset = response.headers.get_content_charset() or "utf-8"
        parser = Text()
        parser.feed(raw.decode(charset, errors="strict"))
        text = normalize("".join(parser.parts))
        if len(text) < 100:
            raise ValueError("Empty or incomplete source")
        return text

def pedagogical_screen(questions):
    """Descriptive statistics and triage flags, not a difficulty calibration."""
    levels = {"1": 0, "2": 0, "3": 0}
    room_levels = {str(room): dict(levels) for room in range(10)}
    coverage_levels = dict(levels)
    longest = []
    strong_length_gap = []
    pending_by_work = {}
    for q in questions:
        level = str(q["level"])
        room = str(q["room"])
        levels[level] += 1
        room_levels[room][level] += 1
        if q.get("excerpts"):
            coverage_levels[level] += 1
        if q.get("category") != "theory" and not q.get("excerpts"):
            key = (q["author"], q["work"])
            pending_by_work[key] = pending_by_work.get(key, 0) + 1
        lengths = [len(normalize(option)) for option in q["options"]]
        answer = len(normalize(q["correct"]))
        distractors = [len(normalize(option)) for option in q["options"] if option != q["correct"]]
        if distractors and answer > max(distractors):
            longest.append(q["id"])
        # A deliberately conservative flag: longest correct answer by at
        # least 25 characters AND 50 percent. Not evidence of invalidity.
        if distractors and answer - max(distractors) >= 25 and answer >= 1.5 * max(distractors):
            strong_length_gap.append({"question": q["id"], "room": q["room"],
                                      "level": q["level"], "answer_chars": answer,
                                      "distractor_chars": sorted(distractors)})
    return {"levels": levels, "room_levels": room_levels,
            "excerpt_questions_by_level": coverage_levels,
            "strict_longest_count": len(longest), "strict_longest_ids": longest,
            "strong_length_gap_count": len(strong_length_gap),
            "strong_length_gap": strong_length_gap,
            "pending_by_work": [{"author": a, "work": w, "missing": n}
                                for (a, w), n in sorted(pending_by_work.items(),
                                                       key=lambda item: (-item[1], item[0]))],
            "limitations": "Assigned levels are editorial labels. Answer-length differences are triage flags, not defects. Empirical difficulty, discrimination and distractor functioning require student response data."}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check-source", action="store_true", help="Opt in to network retrieval of official school pages")
    p.add_argument("--max-sources", type=int, default=0, help="Limit unique sources; 0 means all")
    p.add_argument("--timeout", type=float, default=8)
    p.add_argument("--output", type=Path)
    a = p.parse_args()
    if a.max_sources < 0 or a.timeout <= 0:
        p.error("invalid source limit or timeout")
    files = sorted(f for f in BANK.glob("*-draft-*.json") if re.fullmatch(r"(bank|comparative|theory)-draft-\d+\.json", f.name))
    questions = []
    collections = []
    work_counts = {}
    for f in files:
        qs = json.loads(f.read_text(encoding="utf-8"))["questions"]
        questions.extend(qs)
        collections.append({"file":f.name, "total":len(qs), "with_excerpts":sum(bool(q.get("excerpts")) for q in qs)})
        for q in qs:
            if q.get("category") in {"theory","comparative"}:
                continue
            key = q.get("entryId") or q["work"]
            w = work_counts.setdefault(key, {"work":q["work"], "author":q["author"], "source":q["sourceUrl"],"total":0,"with_excerpts":0})
            w["total"] += 1
            w["with_excerpts"] += bool(q.get("excerpts"))
    cache = {}
    attempts = 0
    results = []
    for q in questions:
        for i,e in enumerate(q.get("excerpts", []), 1):
            url = e.get("verifiedUrl") or e["url"]
            status = "not_checked"
            if a.check_source:
                if url not in cache and (not a.max_sources or attempts < a.max_sources):
                    attempts += 1
                    # Retry transient transport failures, without treating an
                    # unreachable source as a textual match or changing its URL.
                    for retry in range(3):
                        try:
                            cache[url] = (fetch(url, a.timeout), None)
                            break
                        except Exception as exc:
                            cache[url] = (None, type(exc).__name__)
                            if retry < 2:
                                time.sleep(1.5 * (retry + 1))
                    time.sleep(0.4)
                if url in cache:
                    source, error = cache[url]
                    status = "unavailable" if error else ("literal_match" if normalize(e["text"]) in source else "not_found")
            results.append({"question":q["id"],"excerpt_index":i,"work":e["work"],"source":url,"locator":e["locator"],"status":status,"source_error":cache.get(url,(None,None))[1] if status == "unavailable" else None})
    # Record a distinct review queue: source match is not a relevance or rights decision.
    review_queue = []
    pilot_path = BANK / "reading-review-pilot.json"
    pilot = json.loads(pilot_path.read_text(encoding="utf-8"))["reviews"] if pilot_path.exists() else []
    pilot_by_id = {x["question"]: x for x in pilot}
    if len(pilot_by_id) != len(pilot):
        raise ValueError("Duplicate item-level review")
    question_ids = {q["id"] for q in questions if q.get("category") != "theory" and q.get("excerpts")}
    if not set(pilot_by_id).issubset(question_ids):
        raise ValueError("Review references a missing literary question or excerpt")
    by_question = {}
    for item in results:
        by_question.setdefault(item["question"], []).append(item)
    for q in questions:
        if q.get("category") == "theory":
            continue
        checks = by_question.get(q["id"], [])
        state = "no_excerpt" if not checks else ("source_issue" if any(x["status"] in {"not_found","unavailable"} for x in checks) else ("source_pending" if any(x["status"] == "not_checked" for x in checks) else "literal_match"))
        review_queue.append({"question":q["id"],"work":q["work"],"author":q["author"],"category":q.get("category","anthology"),"source_state":state,
                             "source_locator":q["sourceLocator"],"source_url":q["sourceUrl"],
                             "philological_review":pilot_by_id.get(q["id"], {}).get("philological_review","pending"),
                             "context_review":pilot_by_id.get(q["id"], {}).get("context_review","pending"),
                             "rights_review":pilot_by_id.get(q["id"], {}).get("rights_review","pending"),
                             "review_note":pilot_by_id.get(q["id"], {}).get("note","")})
    report = {"total_questions":len(questions),
              "pedagogical_screen":pedagogical_screen(questions),
              "review_queue":review_queue,
              "reviewed_indicators_questions":len(pilot_by_id),
              "literary_questions":sum(q.get("category")!="theory" for q in questions),
              "questions_with_excerpts":sum(bool(q.get("excerpts")) for q in questions),
              "comparative_with_excerpts":sum(q.get("category")=="comparative" and bool(q.get("excerpts")) for q in questions),
              "excerpt_records":len(results),
              "status_counts":dict(Counter(x["status"] for x in results)),
              "collections":collections,
              "works":sorted(work_counts.values(),key=lambda x:(x["with_excerpts"]/x["total"],x["work"])),
              "unfilled_question_ids":[q["id"] for q in questions if q.get("category")!="theory" and not q.get("excerpts")],
              "checks":results,
              "limitations":"Literal matches are preliminary; manual philological and rights review remains required. Unavailable is not a mismatch. No automatic approval."}
    out = json.dumps(report,ensure_ascii=False,indent=2)+"\n"
    if a.output:
        a.output.write_text(out,encoding="utf-8")
    else:
        print(out,end="")

if __name__ == "__main__":
    main()
