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


# These labels record editorial decisions, not legal clearance.
FULL_WORK = {"v3-barbary-08", "v3-rodolinos-08", "v3-theatre-advanced-03",
             "v3-compare-dusk-theatre-02", "v3-free-advanced-01"}
PARATEXT = {"v3-sphrantzes-01", "v3-katalogia-09", "v3-rodolinos-01",
            "v3-kolokotronis-memoir-08", "v3-solomos-thoughts-08",
            "v3-soutsos-01", "v3-vasileiadis-08", "v3-sikelianos-agrafon-08",
            "v3-porfyras-deep-03", "v3-enrich24-3-14-4", "v3-enrich24-3-18-4",
            "v3-compare-04-02-1"}
HISTORICAL = {"v3-sphrantzes-09"}
TRANSLATIONS = {"Θεία Κωμωδία – Το τέλος του Οδυσσέα", "Ο Δον Κιχώτης – κεφάλαιο 21",
                "Ο Αρχοντοχωριάτης", "Βασιλιάς Ληρ", "Περί φιλίας", "Σονέτο"}
PROTECTED = {"Οι μοιραίοι", "Πάλι μεθυσμένος είσαι", "Οι πόνοι της Παναγιάς",
             "Το πέρασμά σου", "Το Ανθρωπιστικό Ιδανικό",
             "Το εσωτερικό διάγραμμα της Θείας Κωμωδίας"}

def reading_route(q):
    ident = q["id"]
    works = set(q["work"].split(" / "))
    if ident in HISTORICAL:
        return "historical_reference_supplied" if q.get("referenceUrl") == "https://doi.org/10.1017/9781139626880.051" else "historical_source_required"
    if ident in FULL_WORK:
        return "whole_work_or_form"
    if ident in PARATEXT:
        return "school_paratext"
    if works & TRANSLATIONS:
        return "translation_rights_pending"
    if works & PROTECTED:
        return "author_rights_pending"
    return "unclassified"

def lexical_key(s):
    # Ignore accents, punctuation, case and final sigma for screening only.
    decomposed = unicodedata.normalize("NFD", s.casefold())
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(re.findall(r"\w+", stripped, flags=re.UNICODE))

def quality_screen(questions):
    """Generate a reproducible triage report, not automatic semantic judgments."""
    from collections import defaultdict
    prompts = defaultdict(list)
    sets = defaultdict(list)
    distractors = defaultdict(list)
    by_work = defaultdict(list)
    normalized_option_collisions = []
    missing_routes = []
    correct_positions = Counter()
    for q in questions:
        ident = q["id"]
        work = q["work"]
        key = lexical_key(q["prompt"])
        prompts[(work, key)].append(ident)
        opts = [lexical_key(o) for o in q["options"]]
        correct_key = lexical_key(q["correct"])
        if len(opts) != len(set(opts)):
            normalized_option_collisions.append(ident)
        if q["correct"] in q["options"]:
            correct_positions[str(q["options"].index(q["correct"]) + 1)] += 1
        sets[(work, tuple(sorted(opts)))].append((ident, correct_key))
        for o in q["options"]:
            if o != q["correct"]:
                distractors[lexical_key(o)].append({"id":ident,"work":work})
        tokens = set(key.split())
        by_work[work].append((ident, tokens, key))
        if q.get("category") != "theory" and not q.get("excerpts"):
            missing_routes.append({"id":ident,"work":work,"route":reading_route(q),
                                   "source_locator":q["sourceLocator"],"source_url":q["sourceUrl"]})
    repeated_prompts = [{"work":w,"ids":ids} for (w,k),ids in prompts.items() if len(ids)>1]
    repeated_sets = [{"work":w,"ids":[i for i,c in ids],
                      "different_correct_keys":len({c for i,c in ids})>1}
                     for (w,k),ids in sets.items() if len(ids)>1]
    repeated_distractors = [{"normalized_text":k,"count":len(items),
                            "works":len({x["work"] for x in items}),"occurrences":items}
                           for k,items in distractors.items() if len(items)>1]
    repeated_distractors.sort(key=lambda x:(-x["works"],-x["count"],x["normalized_text"]))
    near_prompts = []
    for work,items in by_work.items():
        for i,(a,at,ak) in enumerate(items):
            for b,bt,bk in items[i+1:]:
                if ak==bk or min(len(at),len(bt))<5:
                    continue
                score = len(at & bt)/len(at | bt)
                if score>=0.72:
                    near_prompts.append({"work":work,"ids":[a,b],"jaccard":round(score,3)})
    near_prompts.sort(key=lambda x:(-x["jaccard"],x["ids"]))
    return {"questions_screened":len(questions),
            "no_excerpt_routes":dict(Counter(x["route"] for x in missing_routes)),
            "no_excerpt_items":missing_routes,
            "normalized_option_collisions":normalized_option_collisions,
            "exact_prompt_groups":repeated_prompts,
            "repeated_option_set_groups":repeated_sets,
            "repeated_distractor_groups":repeated_distractors,
            "cross_work_distractor_groups":sum(x["works"]>1 for x in repeated_distractors),
            "near_prompt_pairs":near_prompts,
            "stored_correct_positions":dict(correct_positions),
            "limitations":"Lexical similarity is not semantic equivalence. Repeated options may be justified by a shared technical term. Stored answer positions do not establish runtime presentation order. Rights routes are cautious editorial categories, not legal determinations. No changes are made to questions by this audit."}


def cross_collection_screen(questions, provenance):
    """Flag potentially redundant items without treating similarity as equivalence."""
    from collections import defaultdict
    exact_global = defaultdict(list)
    same_answer = defaultdict(list)
    option_sets = defaultdict(list)
    contexts = defaultdict(list)
    ids = Counter(q["id"] for q in questions)
    invalid_correct = []
    categories = defaultdict(Counter)
    room_categories = defaultdict(Counter)
    for q in questions:
        ident = q["id"]
        category = q.get("category", "anthology")
        categories[category][str(q["level"])] += 1
        room_categories[str(q["room"])][category] += 1
        if q["options"].count(q["correct"]) != 1:
            invalid_correct.append(ident)
        prompt = lexical_key(q["prompt"])
        answer = lexical_key(q["correct"])
        exact_global[prompt].append(q)
        same_answer[(q["work"], answer)].append(q)
        option_sets[tuple(sorted(lexical_key(o) for o in q["options"]))].append(q)
        # Original context is distinct from the author/work metadata.
        context = lexical_key(q.get("text", ""))
        if context:
            contexts[(q["work"], context)].append(q)

    def item(q):
        return {"id": q["id"], "collection": provenance[q["id"]],
                "work": q["work"], "level": q["level"], "prompt": q["prompt"],
                "correct": q["correct"]}

    def clusters(mapping):
        return [list(map(item, group)) for group in mapping.values()
                if len(group) > 1 and len({provenance[q["id"]] for q in group}) > 1]

    # Same work + same answer or context can represent legitimate distinct skills.
    answer_clusters = clusters(same_answer)
    context_clusters = clusters(contexts)
    prompt_clusters = clusters(exact_global)
    option_clusters = clusters(option_sets)
    answer_clusters.sort(key=lambda group: (-len(group), group[0]["id"]))
    context_clusters.sort(key=lambda group: (-len(group), group[0]["id"]))
    prompt_clusters.sort(key=lambda group: (-len(group), group[0]["id"]))
    option_clusters.sort(key=lambda group: (-len(group), group[0]["id"]))
    near_cross = []
    # Screen long prompts across works/collections; short formulaic questions
    # are handled by exact matching instead. No claim of semantic equivalence.
    prepared = [(q, lexical_key(q["prompt"])) for q in questions]
    prepared = [(q, k, set(k.split())) for q, k in prepared if len(set(k.split())) >= 6]
    for i, (a, ak, at) in enumerate(prepared):
        for b, bk, bt in prepared[i+1:]:
            if provenance[a["id"]] == provenance[b["id"]] or ak == bk:
                continue
            if min(len(at), len(bt)) / max(len(at), len(bt)) < 0.85:
                continue
            score = len(at & bt) / len(at | bt)
            if score >= 0.85:
                near_cross.append({"a": item(a), "b": item(b),
                                   "jaccard": round(score, 3)})
    near_cross.sort(key=lambda x: (-x["jaccard"], x["a"]["id"], x["b"]["id"]))
    return {"duplicate_ids": [k for k, n in ids.items() if n > 1],
            "invalid_correct_occurrences": invalid_correct,
            "category_levels": dict(categories), "room_categories": dict(room_categories),
            "cross_collection_exact_prompts": prompt_clusters,
            "cross_collection_same_work_answers": answer_clusters,
            "cross_collection_same_work_contexts": context_clusters,
            "cross_collection_option_sets": option_clusters,
            "cross_collection_near_prompts": near_cross,
            "limitations": "Candidate groups require manual adjudication. Reuse of the same text, correct term or question template may be pedagogically justified; do not delete automatically."}



def anthology_skill_screen(questions):
    """Recalculate catalogue coverage from question IDs, not declared counts.

    Unrepresented room/entry combinations are candidates, not proven gaps.
    A lyric, dramatic dialogue or essay need not exhibit every narrative feature.
    Comparative participation is reported separately, not counted as standalone.
    """
    catalogue = json.loads((BANK / "anthology-coverage.json").read_text(encoding="utf-8"))["entries"]
    by_id = {e["id"]: e for e in catalogue}
    by_title = {e.get("legacyBankTitle", e["work"]): e["id"] for e in catalogue}
    if len(by_id) != len(catalogue) or len(by_title) != len(catalogue):
        raise ValueError("Ambiguous catalogue entries")
    rows = {e["id"]: {"id": e["id"], "work": e["work"], "author": e["author"],
                       "period": e["period"], "standalone": 0, "comparative": 0,
                       "skills": [0] * 10, "excerpt_skills": [0] * 10,
                       "comparative_skills": [0] * 10, "levels": [0] * 3,
                       "genres": []} for e in catalogue}
    for q in questions:
        if q.get("category") == "theory":
            continue
        room = q["room"]
        if q.get("category") == "comparative":
            for eid in q["comparisonEntryIds"]:
                row = rows[eid]
                row["comparative"] += 1
                row["comparative_skills"][room] += 1
            continue
        eid = q.get("entryId") or by_title[q["work"]]
        row = rows[eid]
        row["standalone"] += 1
        row["skills"][room] += 1
        row["levels"][q["level"] - 1] += 1
        row["excerpt_skills"][room] += bool(q.get("excerpts"))
        if q.get("genre") and q["genre"] not in row["genres"]:
            row["genres"].append(q["genre"])
    by_period = {}
    drift = []
    for eid, row in rows.items():
        e = by_id[eid]
        row["missing_standalone_skills"] = [i for i, n in enumerate(row["skills"]) if n == 0]
        row["missing_including_comparative"] = [i for i, n in enumerate(row["skills"])
                                                 if n == 0 and row["comparative_skills"][i] == 0]
        row["comparative_fills"] = [i for i in row["missing_standalone_skills"]
                                     if row["comparative_skills"][i] > 0]
        row["skills_without_excerpt"] = [i for i, n in enumerate(row["skills"])
                                           if n > 0 and row["excerpt_skills"][i] == 0]
        actual_topics = [i for i, n in enumerate(row["skills"]) if n]
        if e["draftQuestions"] != row["standalone"] or sorted(e["draftTopics"]) != actual_topics:
            drift.append({"id": eid, "declared_questions": e["draftQuestions"],
                          "actual_questions": row["standalone"],
                          "declared_topics": e["draftTopics"], "actual_topics": actual_topics})
        period = by_period.setdefault(e["period"], {"entries": 0, "questions": 0,
                                      "standalone_skill_cells": 0, "combined_skill_cells": 0})
        period["entries"] += 1
        period["questions"] += row["standalone"]
        period["standalone_skill_cells"] += 10 - len(row["missing_standalone_skills"])
        period["combined_skill_cells"] += 10 - len(row["missing_including_comparative"])
    all_rows = list(rows.values())
    standalone_cells = sum(10 - len(r["missing_standalone_skills"]) for r in all_rows)
    combined_cells = sum(10 - len(r["missing_including_comparative"]) for r in all_rows)
    return {"catalogue_entries": len(catalogue),
            "covered_entries": sum(r["standalone"] > 0 for r in all_rows),
            "standalone_questions": sum(r["standalone"] for r in all_rows),
            "comparative_participations": sum(r["comparative"] for r in all_rows),
            "standalone_skill_cells": standalone_cells,
            "combined_skill_cells": combined_cells,
            "full_standalone_entries": sum(not r["missing_standalone_skills"] for r in all_rows),
            "full_combined_entries": sum(not r["missing_including_comparative"] for r in all_rows),
            "missing_by_room": [sum(i in r["missing_standalone_skills"] for r in all_rows) for i in range(10)],
            "missing_combined_by_room": [sum(i in r["missing_including_comparative"] for r in all_rows) for i in range(10)],
            "catalogue_drift": drift, "by_period": by_period, "entries": all_rows,
            "limitations": "Room assignments are editorial metadata, not a validated skill measurement. Missing room-entry combinations require genre-specific review; comparative questions do not necessarily cover a skill independently for both works. The internal catalogue is not independently checked against the official contents by this function."}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--strict", action="store_true", help="Fail on incomplete source comparison or exact lexical collisions; requires --check-source")
    p.add_argument("--check-source", action="store_true", help="Opt in to network retrieval of official school pages")
    p.add_argument("--max-sources", type=int, default=0, help="Limit unique sources; 0 means all")
    p.add_argument("--timeout", type=float, default=8)
    p.add_argument("--output", type=Path)
    a = p.parse_args()
    if a.strict and (not a.check_source or a.max_sources):
        p.error("--strict requires --check-source and --max-sources 0")
    if a.max_sources < 0 or a.timeout <= 0:
        p.error("invalid source limit or timeout")
    files = sorted(f for f in BANK.glob("*-draft-*.json") if re.fullmatch(r"(bank|comparative|theory)-draft-\d+\.json", f.name))
    questions = []
    collections = []
    work_counts = {}
    provenance = {}
    for f in files:
        qs = json.loads(f.read_text(encoding="utf-8"))["questions"]
        questions.extend(qs)
        for q in qs:
            provenance[q['id']] = f.name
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
              "quality_screen":quality_screen(questions),
              "cross_collection_screen":cross_collection_screen(questions, provenance),
              "anthology_skill_screen":anthology_skill_screen(questions),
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
        cross = report["cross_collection_screen"]
        keys = ("duplicate_ids", "invalid_correct_occurrences",
                "cross_collection_exact_prompts", "cross_collection_same_work_answers",
                "cross_collection_same_work_contexts", "cross_collection_option_sets",
                "cross_collection_near_prompts")
        print("Cross-collection triage:", {k: len(cross[k]) for k in keys})
        print("Category levels:", dict(cross["category_levels"]))
        print("Room levels:", report["pedagogical_screen"]["room_levels"])
        skills = report["anthology_skill_screen"]
        print("Anthology skill coverage:", {k: v for k, v in skills.items()
              if k not in ("entries", "by_period", "limitations")})
        print("Anthology skill coverage by period:", json.dumps(skills["by_period"], ensure_ascii=False))
        if skills["catalogue_drift"]:
            raise ValueError("Catalogue coverage differs from actual bank")
        if skills["covered_entries"] != skills["catalogue_entries"]:
            raise ValueError("Catalogue entry missing standalone question")
        for k in ("cross_collection_exact_prompts", "cross_collection_same_work_answers",
                  "cross_collection_option_sets", "cross_collection_near_prompts"):
            print(k + " (first 5):", json.dumps(cross[k][:5], ensure_ascii=False))
    else:
        print(out,end="")
    if a.strict:
        quality = report["quality_screen"]
        failures = {k: len(quality[k]) for k in ("normalized_option_collisions", "exact_prompt_groups", "repeated_option_set_groups", "repeated_distractor_groups") if quality[k]}
        failures.update({k: v for k, v in report["status_counts"].items() if k != "literal_match" and v})
        if report["excerpt_records"] == 0:
            failures["empty_excerpt_bank"] = 1
        if failures:
            raise ValueError("Publication audit failed: " + json.dumps(failures))
        print("PASS: complete literal source comparison and no exact lexical collisions; not independent philological approval.")

if __name__ == "__main__":
    main()
