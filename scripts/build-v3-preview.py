"""Build the v3 release candidate, retaining the validated v2 game engine."""
from pathlib import Path
import csv
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import shutil

root = Path(__file__).resolve().parents[1]
bankdir = root / "question-bank-v3"
version = (root / "VERSION").read_text(encoding="utf-8").strip()
assert re.fullmatch(r"3\.0\.0-rc\.\d+", version)
subprocess.run([sys.executable, str(root / "scripts/build.py")], check=True)
subprocess.run(["node", str(bankdir / "validate-drafts.mjs")], check=True)
catalogue = json.loads((bankdir / "anthology-coverage.json").read_text(encoding="utf-8"))["entries"]
by_id = {e["id"]: e for e in catalogue}
by_title = {e.get("legacyBankTitle", e["work"]): e for e in catalogue}
# Prior first editorial passes (not independent approval); later batches require explicit additions.
reviewed_files = {f"bank-draft-{i:02d}.json" for i in range(1, 25)} | {"theory-draft-01.json", "theory-draft-02.json", "comparative-draft-01.json", "comparative-draft-02.json", "comparative-draft-03.json", "comparative-draft-04.json", "comparative-draft-05.json"}
# Additional filters follow the printed anthology's contents; retain the historical period.
def entry_filters(e):
    group, number = map(int, e["id"].split("-"))
    labels = [e["period"]]
    if group == 1:
        if number <= 16:
            labels.append("Δημοτικό τραγούδι")
            labels.append(next(label for limit, label in [
                (2, "Παραλογές"), (5, "Ακριτικά τραγούδια"),
                (8, "Του Χάροντα – Του Κάτω Κόσμου"),
                (13, "Ιστορικά τραγούδια"), (16, "Κλέφτικα τραγούδια")
            ] if number <= limit))
        else:
            labels.append("Η λόγια δημιουργία")
            labels.append({17:"Έπος του Διγενή Ακρίτα", 18:"Πτωχοπροδρομικά",
                           19:"Ιπποτικά μυθιστορήματα", 20:"Χρονικά", 21:"Θρήνοι"}[number])
    elif group == 2:
        labels.append("Καταλόγια" if number == 1 else "Κυπριακά" if number == 2 else "Κρητική λογοτεχνία")
    elif group == 3:
        labels.append(next(label for limit, label in [
            (2,"Λαϊκές αφηγήσεις"), (4,"Εκκλησιαστική ρητορική"),
            (11,"Νεοελληνικός Διαφωτισμός"), (14,"Οι πρόδρομοι"),
            (19,"Απομνημονεύματα")
        ] if number <= limit))
    elif group == 5:
        labels.append("Ποίηση του Ρομαντισμού" if number <= 5 else "Η πεζογραφία – Το μυθιστόρημα")
    elif group == 7:
        labels.append("Ποίηση της Νέας Αθηναϊκής Σχολής" if number <= 29 else "Δημοτικισμός")
    return labels

questions = []
for p in sorted(bankdir.glob("*-draft-*.json")):
    if not re.fullmatch(r"(bank|comparative|theory)-draft-\d+\.json", p.name):
        continue
    for q in json.loads(p.read_text(encoding="utf-8"))["questions"]:
        q = dict(q)
        if q.get("category") == "theory":
            periods = ["Θεωρία λογοτεχνίας"]
            authors = [q["author"]]
        elif q.get("category") == "comparative":
            periods = list(dict.fromkeys(label for eid in q["comparisonEntryIds"] for label in entry_filters(by_id[eid])))
            authors = list(dict.fromkeys(by_id[eid]["author"] for eid in q["comparisonEntryIds"]))
        else:
            e = by_id[q["entryId"]] if q.get("entryId") else by_title[q["work"]]
            periods = entry_filters(e)
            authors = [e["author"]]
        if q.get("category") == "comparative":
            q["readingRefs"] = [dict(r, work=by_id[r["entryId"]]["work"], author=by_id[r["entryId"]]["author"]) for r in q["sourceRefs"]]
        else:
            q["readingRefs"] = [{"url": q["sourceUrl"], "locator": q["sourceLocator"], "work": q["work"], "author": q["author"]}]
        q.update(periods=periods, authors=authors, reviewed=p.name in reviewed_files)
        questions.append(q)
assert len(questions) == 1414
assert len({q["id"] for q in questions}) == 1414
assert sum(q["reviewed"] for q in questions) == 1414
html = (root / "dist/index.html").read_text(encoding="utf-8")
def replace_once(old, new):
    global html
    if html.count(old) != 1:
        raise RuntimeError(f"Expected unique patch anchor: {old[:100]!r}, got {html.count(old)}")
    html = html.replace(old, new, 1)


# Rename the second physical room without changing its thematic category or index.
replace_once("['Αίθουσα καθρεφτών','#55717a','#d3d2be','#315f75']", "['Αίθουσα των Ειδώλων','#55717a','#d3d2be','#315f75']")

# Enlarged gallery: preserve the legacy archive, gate and principal axis; add a
# separate eastern stair plaza and a rear gallery. Patch only the v3 build.
replace_once("const W=27,H=23;", "const W=35,H=29;")
replace_once("for(let z of [7,8,12,13,17,18])for(let x of [2,6,15,23])", "for(let z of [7,8,12,13,17,18,23,24])for(let x of [2,6,15,20,30,32])")
replace_once("if([0,5,9].includes(r)){for(let z=11;z<=16;z++)for(let x=16;x<=18;x++)map[z][x]=0;for(let z=12;z<=16;z++)for(let x=17;x<=18;x++)map[z][x]=3;if(!floor){map[16][17]=0;map[16][18]=0;}else{map[11][17]=0;map[11][18]=0;}}", "if([0,5,9].includes(r)){for(let z=12;z<=16;z++)for(let x=25;x<=26;x++)map[z][x]=3;if(!floor){map[16][25]=0;map[16][26]=0;}}")
replace_once("for(let z of [9,16,20,21])", "for(let z of [9,16,20,21,25,26,27])")
replace_once("if([0,5,9].includes(r))for(let z of [10,11,17,18])for(let x=16;x<=19;x++)map[z][x]=0;", "for(let z=1;z<H-1;z++)for(let x=22;x<=24;x++)if(map[z][x]===2)map[z][x]=0; if([0,5,9].includes(r))for(let z=8;z<=21;z++)for(let x=22;x<=29;x++)if(map[z][x]===2)map[z][x]=0;")
replace_once("l.floor&&x>=17&&x<=18&&z>=12&&z<=16", "l.floor&&x>=25&&x<=26&&z>=12&&z<=16")
replace_once("!l.floor&&x>=16&&x<=18&&z>=11&&z<=16", "!l.floor&&x>=24&&x<=26&&z>=11&&z<=16")
replace_once("let x=17.5,z=16.5;if(!l.floor)", "let x=25.5,z=16.5;if(!l.floor)")
replace_once("stairs=[17.5,16.5]", "stairs=[25.5,16.5]")
replace_once("s?.floor?[17.5,11.5]:stairs", "s?.floor?[25.5,11.5]:stairs")
replace_once("cam={x:17.5,z:s.floor?10.4:17.5", "cam={x:25.5,z:s.floor?10.4:17.5")
# Extend lighting along the larger galleries and mark the stair plaza independently.
replace_once("for(let z of [2.5,6.5,11.5]){m.cyl(11.5", "for(let z of [2.5,6.5,11.5,17.5,23.5]){m.cyl(11.5")
replace_once("// Ascending flight at ground level; descending flight and open stairwell upstairs.", """// Distinctively lit stair plaza, with no shelves in its approach zone.
if([0,5,9].includes(l.r)){for(let z of [9.5,19.5]){m.cyl(25.5,3.0,z,.07,.45,'#b79d65');m.cyl(25.5,2.85,z,.58,.12,'#b79d65');for(let i=0;i<6;i++){let a=i*Math.PI/3;m.cyl(25.5+.44*Math.cos(a),2.91,z+.44*Math.sin(a),.055,.16,'#fff0ae',8,1)}}for(let z of [9.5,10.5,17.5,18.5,19.5])m.box(25.5,.007,z,3.2,.018,.96,'#6f526e');}
// Ascending flight at ground level; descending flight and open stairwell upstairs.""")
# Increase the raycasting distance to suit the expanded floor.
replace_once("if(dep>25)continue;", "if(dep>38)continue;")

# Render less frequently on low-quality devices, without changing simulation ticks.
# Suspend animation while a modal is open or the document is hidden.
replace_once("if((!modal&&(stamp!==frame.stamp||opening||t-(frame.paint||0)>100))||!frame.drawn)", "if(!document.hidden&&!modal&&(!frame.drawn||((t-(frame.paint||0)>=v3FrameInterval())&&(stamp!==frame.stamp||opening||(!preferences.motion&&t-(frame.paint||0)>=v3IdleInterval())))))")
replace_once("if(t-(frame.markers||0)>80){updateAdventureMarkers(t);frame.markers=t}", "if(!document.hidden&&!modal&&t-(frame.markers||0)>=v3MarkerInterval()){updateAdventureMarkers(t);frame.markers=t}")
replace_once("function hide(){modal=false;$('overlay').hidden=true;view.focus()}", "function hide(){modal=false;$('overlay').hidden=true;frame.drawn=false;frame.markers=0;view.focus()}")

# Keep preview save data isolated from the production game.
replace_once("STORE='literary-room-v105-progress'", "STORE='literary-room-v3-preview-progress'")
replace_once("BANKSTORE='literary-room-v10-bank'", "BANKSTORE='literary-room-v3-preview-legacy-disabled'")
replace_once("LEVELSTORE='literary-room-v10-levels'", "LEVELSTORE='literary-room-v3-preview-levels'")
# Replace only the room question selection step, not movement, puzzles or scoring.
start = html.index("function start(){let rows=available();")
a = html.index("let rooms=rows.map(", start)
b = html.index("let teams=", a)
html = html[:a] + "let rooms=selectV3Rooms(rows,level);" + html[b:]
payload = json.dumps(questions, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
runtime = (root / "scripts/v3-preview-runtime.js").read_text(encoding="utf-8")
replace_once("menu();requestAnimationFrame(frame);", "const V3_DATA="+payload+";\n"+runtime+"\nmenu();requestAnimationFrame(frame);")
# Distinguish the ten thematic rooms in the menu without changing their order or data.
room_accents = ["#d9b96d", "#8bc2cd", "#c5a5e5", "#e7a58d", "#a9c88b", "#e7c57f", "#9eb9e9", "#d7a1b4", "#b8c2a0", "#d8d1bd"]
room_css = ".checkgrid label:has(input[data-room]){border-inline-start:3px solid var(--room-accent,#d7b87b);padding:4px 7px;border-radius:4px}.checkgrid label:has(input[data-room]:checked){background:#ffffff0b}.checkgrid input[data-room]{accent-color:var(--room-accent,#d7b87b)}"
for i, accent in enumerate(room_accents):
    room_css += f'.checkgrid label:has(input[data-room][value="{i}"]){{--room-accent:{accent}}}'
replace_once("</style>", room_css + "\\n</style>")

replace_once("</style>", '.app-citation{box-sizing:border-box;width:min(100% - 2rem,70ch);margin:1rem auto;padding:.75rem 1rem;border:1px solid currentColor;border-radius:.65rem;text-align:start;overflow-wrap:anywhere;line-height:1.55}.app-citation summary{cursor:pointer;font-weight:650}.app-citation :focus-visible{outline:2px solid currentColor;outline-offset:3px}.app-citation a{color:inherit;text-decoration:underline}.app-citation p{margin:.5rem 0}\n</style>')
replace_once("</body>", '<details class="app-citation"><summary>Σχετικά με την εφαρμογή · Παραπομπή</summary>\n  <p>Ιωάννης Κ. Τζωρτζακάκης · Έκδοση __APP_VERSION__</p>\n  <p>Ερμηνεία λογοτεχνικών κειμένων της Α΄ Λυκείου με γρίφους που οδηγούν στο αντίστοιχο σχολικό απόσπασμα.</p>\n  <p>Τζωρτζακάκης, Ι. Κ. (2026). <cite>Απόδραση από τη Βιβλιοθήκη 3D</cite> (έκδοση __APP_VERSION__) [Λογισμικό].</p>\n  <p><a href="https://github.com/itzortzak/Library-Escape/releases">Αρχείο εκδόσεων</a> · <a href="https://doi.org/10.5281/zenodo.24794304">DOI προηγούμενης έκδοσης RC.6</a> · <a href="https://github.com/itzortzak/Library-Escape/blob/main/README.md">Τεκμηρίωση και σύνδεσμοι προς το σχολικό ανθολόγιο.</a></p>\n</details>\n</body>')
replace_once("Το μυστήριο του χαμένου χειρογράφου · v2.0.0-rc.3", "Το μυστήριο του χαμένου χειρογράφου · v" + version)
html = html.replace("__APP_VERSION__", version)
scripts = re.findall(r"<script[^>]*>(.*?)</script>", html, re.S)
assert len(scripts) == 3
with tempfile.TemporaryDirectory() as td:
    for i, script in enumerate(scripts):
        path = Path(td) / f"script-{i}.js"
        path.write_text(script, encoding="utf-8")
        subprocess.run(["node", "--check", str(path)], check=True)
out = root / "dist-v3"
out.mkdir(exist_ok=True)
data = html.encode("utf-8")
(out / "index.html").write_bytes(data)
(out / ".nojekyll").touch()
for name in ["README.txt", "CHANGELOG.md", "VERSION", "VALIDATION.txt", "CITATION.cff"]:
    shutil.copyfile(root / name, out / name)
(out / "SHA256SUMS").write_text(hashlib.sha256(data).hexdigest()+"  index.html\n", encoding="utf-8")
(out / "PREVIEW.txt").write_text("Υποψήφια έκδοση. 1414 ερωτήσεις πρώτης επιμέλειας. Απαιτείται ανεξάρτητη αξιολόγηση και δοκιμή με μαθητές. Εμφανίζονται επιλεγμένα αυτούσια χωρία όπου έχουν ενσωματωθεί, με παραπομπή στο σχολικό ανθολόγιο. Οι υπόλοιπες ερωτήσεις παρέχουν συγκεκριμένο εντοπισμό και σύνδεσμο.\n", encoding="utf-8")
with (out / "catalogue.csv").open("w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f, delimiter=";")
    w.writerow(["ID","Έργο","Συγγραφέας","Αίθουσα","Δυσκολία","Πρώτη επιμέλεια","Ερώτηση","Σωστή απάντηση","Αιτιολόγηση","Πηγή","Εντοπισμός χωρίου","Αυτούσια χωρία"])
    def cell(v):
        v = str(v if v is not None else "")
        return "'" + v if v.startswith(("=", "+", "-", "@")) else v
    for q in questions:
        w.writerow([cell(v) for v in [q["id"],q["work"],q["author"],q["room"]+1,q["level"],"Ναι" if q["reviewed"] else "Όχι",q["prompt"],q["correct"],q["why"],q["sourceUrl"],q["sourceLocator"]," | ".join(e["text"] for e in q.get("excerpts", []))]])
print("Built v3 release candidate with 1414 first-reviewed questions.")
