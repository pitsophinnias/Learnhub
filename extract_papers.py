"""
extract_papers.py
=================
Extracts IGCSE past-paper questions + mark-scheme answers into JSONL
for HuggingFace / AI model training.

ACTUAL FOLDER STRUCTURE (from tree.txt):
-----------------------------------------
dataset/
    Accounting 0452/
        Accounting 0452 2018 Oct Nov/
            0452_w18_qp_11.pdf
            0452_w18_ms_11.pdf
            ...
        Accounting 0452 2019 Oct Nov/
        ...
    Biology 0610/
        Biology 0610 2018 Oct Nov/
        ...
    Chemistry 0620/
    Computer Science 0478/
    English 0500/
    Mathematics 0607/
    Physics 0625/

KEY FACTS FROM INSPECTING REAL PDFs:
- Paper 1 (component 1x) = MCQ
- Paper 2/3/4 (2x/3x/4x) = Structured theory
- Paper 6 (6x) = Alternative to Practical (structured)
- Paper 5 (5x) = Practical scripts — skip (no extractable text)
- _gt.pdf = grade thresholds, _er.pdf = examiner reports,
  _ci.pdf = confidential instructions, _in.pdf = insert texts,
  _pm.pdf = pre-release material — all skipped, only _qp_ and _ms_ processed

USAGE:
    pip install pdfplumber
    python extract_papers.py
    python extract_papers.py --dataset ./dataset --output ./output
    python extract_papers.py --dataset ./dataset --output ./output --verbose
"""

import re
import json
import argparse
from pathlib import Path
from typing import Optional

try:
    import pdfplumber
except ImportError:
    raise SystemExit("Run:  pip install pdfplumber")


# ─────────────────────────────────────────────────────────────────────────────
#  SUBJECT MAP  — folder name (with spaces) → (display name, code)
# ─────────────────────────────────────────────────────────────────────────────

SUBJECTS = {
    "Accounting 0452":       ("Accounting",        "0452"),
    "Biology 0610":          ("Biology",           "0610"),
    "Chemistry 0620":        ("Chemistry",         "0620"),
    "Computer Science 0478": ("Computer Science",  "0478"),
    "English 0500":          ("English Language",  "0500"),
    "Mathematics 0607":      ("Mathematics",       "0607"),
    "Physics 0625":          ("Physics",           "0625"),
}

# Component number → (paper_type, difficulty)
COMPONENT_INFO = {
    "11": ("mcq",        "basic"),
    "12": ("mcq",        "basic"),
    "13": ("mcq",        "basic"),
    "21": ("structured", "application"),
    "22": ("structured", "application"),
    "23": ("structured", "application"),
    "31": ("structured", "exam-style"),
    "32": ("structured", "exam-style"),
    "33": ("structured", "exam-style"),
    "41": ("structured", "exam-style"),
    "42": ("structured", "exam-style"),
    "43": ("structured", "exam-style"),
    "61": ("structured", "practical"),
    "62": ("structured", "practical"),
    "63": ("structured", "practical"),
}

# Noise words from "DO NOT WRITE IN THIS MARGIN" printed vertically
_MARGIN_NOISE = {"NIGRAM", "SIHT", "NI", "ETIW", "ETIRW", "TON", "OD", "DFD"}

# Session letter → session name (for the year extraction)
SESSION_MAP = {"w": "Oct/Nov", "s": "May/Jun", "m": "Feb/Mar"}


# ─────────────────────────────────────────────────────────────────────────────
#  PDF TEXT EXTRACTION + CLEANING
# ─────────────────────────────────────────────────────────────────────────────

def clean_page(raw: str) -> str:
    lines = []
    for line in raw.split("\n"):
        s = line.strip()
        if s in _MARGIN_NOISE:            continue
        if re.fullmatch(r"[A-Z]{2,8}", s): continue
        if re.fullmatch(r"\d{1,2}", s):    continue
        if "BLANK PAGE" in s:              continue

        line = re.sub(r"\(cid:\d+\)", "", line)
        line = re.sub(r"\*\s*\d{10,}\s*\*", "", line)
        line = re.sub(r"©\s*(?:UCLES|Cambridge)[^\n]*", "", line)
        line = re.sub(r"0\d{3}/\d+/[A-Za-z]/[A-Za-z]/\d{2,4}", "", line)
        line = re.sub(r"\[Turn\s+over\]?", "", line, flags=re.IGNORECASE)
        line = re.sub(r"\bPUBLISHED\b", "", line)
        line = re.sub(r"Page \d+ of \d+", "", line)
        line = line.strip()
        if line:
            lines.append(line)

    text = "\n".join(lines)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


def pdf_to_text(pdf_path: Path, verbose: bool = False) -> str:
    pages = []
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for page in pdf.pages:
                raw = page.extract_text()
                if raw:
                    cleaned = clean_page(raw)
                    if cleaned:
                        pages.append(cleaned)
    except Exception as exc:
        if verbose:
            print(f"    [WARN] {pdf_path.name}: {exc}")
    return "\n\n".join(pages)


# ─────────────────────────────────────────────────────────────────────────────
#  FILE PAIR DISCOVERY — handles "Subject Name YYYY Oct Nov" subfolders
# ─────────────────────────────────────────────────────────────────────────────

def extract_year_from_filename(filename: str) -> str:
    """Extract 4-digit year from CAIE filename e.g. '0625_w25_qp_62' → '2025'."""
    m = re.search(r"_([wmsx])(\d{2})_", filename.lower())
    if m:
        yy = int(m.group(2))
        # CAIE uses 2-digit years: 18→2018, 25→2025
        year = 2000 + yy if yy <= 99 else 1900 + yy
        return str(year)
    return "unknown"


def extract_session_from_filename(filename: str) -> str:
    """Extract session letter from filename e.g. '_w25_' → 'Oct/Nov'."""
    m = re.search(r"_([wmsx])\d{2}_", filename.lower())
    if m:
        return SESSION_MAP.get(m.group(1), "Unknown")
    return "Unknown"


def find_pairs(subject_dir: Path, verbose: bool = False):
    """
    Walk all subdirectories of subject_dir (e.g. 'Physics 0625 2018 Oct Nov').
    Yield (qp_path, ms_path_or_None, year_str, session_str, component) tuples.
    """
    for session_dir in sorted(subject_dir.iterdir()):
        if not session_dir.is_dir():
            continue

        # Build a case-insensitive filename → path dict
        pdfs = {p.name.lower(): p for p in session_dir.glob("*.pdf")}

        for lower, qp_path in sorted(pdfs.items()):
            # Only process question papers; skip _ms_, _gt_, _er_, _ci_, _in_, _pm_
            if "_qp_" not in lower:
                continue

            # Skip Paper 5 (practical confidential instructions — no text)
            comp_m = re.search(r"_qp_(\d+)", lower)
            if not comp_m:
                continue
            component = comp_m.group(1)
            if component.startswith("5"):
                continue

            # Find matching mark scheme
            ms_lower = lower.replace("_qp_", "_ms_")
            ms_path: Optional[Path] = pdfs.get(ms_lower)
            if ms_path is None and verbose:
                print(f"    [WARN] No MS for {qp_path.name}")

            year    = extract_year_from_filename(lower)
            session = extract_session_from_filename(lower)

            yield qp_path, ms_path, year, session, component


# ─────────────────────────────────────────────────────────────────────────────
#  MCQ PARSER
# ─────────────────────────────────────────────────────────────────────────────

def parse_mcq(qp_text: str, ms_text: str) -> list[dict]:
    answer_map: dict[int, str] = {}
    for n, l in re.findall(r"\b(\d{1,2})\s+([A-D])\b", ms_text):
        answer_map[int(n)] = l

    records = []
    for block in re.split(r"\n(?=\d{1,2}\s)", qp_text):
        block = block.strip()
        if not block:
            continue
        nm = re.match(r"^(\d{1,2})\s+", block)
        if not nm:
            continue
        q_num = int(nm.group(1))
        body  = block[nm.end():]

        opts = {}
        for letter, text in re.findall(
            r"(?:^|\n)\s*([A-D])\s+(.*?)(?=\n\s*[A-D]\s|\Z)", body, re.DOTALL
        ):
            opts[letter] = re.sub(r"\s+", " ", text.strip())

        stem_m = re.search(r"\n\s*A\s+", body)
        stem   = re.sub(r"\s+", " ", (body[:stem_m.start()] if stem_m else body).strip())

        if len(opts) < 2:
            continue

        correct = answer_map.get(q_num, "")
        records.append({
            "question_number": q_num,
            "question_type":   "mcq",
            "question_text":   stem,
            "options":         opts,
            "correct_answer":  correct,
            "explanation":     f"The correct answer is {correct}. {opts.get(correct,'')}" if correct else "",
        })
    return records


# ─────────────────────────────────────────────────────────────────────────────
#  STRUCTURED PARSER
# ─────────────────────────────────────────────────────────────────────────────

def parse_ms_answers(ms_text: str) -> dict[str, dict]:
    ms_map: dict[str, dict] = {}
    pat = re.compile(
        r"^(\d+(?:\([a-z]\))?(?:\([ivx]+\))?)\s+(.+?)\s+(\d+)\s*$",
        re.MULTILINE
    )
    for m in pat.finditer(ms_text):
        ref, ans, mks = m.group(1), m.group(2).strip(), int(m.group(3))
        if mks <= 10 and ref not in ms_map:
            ms_map[ref] = {"answer": ans, "marks": mks}
    return ms_map


def parse_structured(qp_text: str, ms_text: str) -> list[dict]:
    ms_map  = parse_ms_answers(ms_text)
    records: list[dict] = []

    current_q:    Optional[str] = None
    current_sub:  Optional[str] = None
    current_part: Optional[str] = None
    q_text:    list[str] = []
    sub_text:  list[str] = []
    part_text: list[str] = []

    TOP_Q  = re.compile(r"^(\d{1,2})\s+([A-Z].+)")
    SUB_Q  = re.compile(r"^\(([a-z])\)\s+(.*)")
    PART_Q = re.compile(r"^\(([ivx]+)\)\s+(.*)")
    TOTAL  = re.compile(r"\[Total:\s*\d+\]", re.IGNORECASE)

    def _save(ref, text):
        text = re.sub(r"\s+", " ", text.strip())
        if not text or len(text) < 8:
            return
        if re.fullmatch(r"[.\s]+", text):
            return
        ms_entry = ms_map.get(ref, {})
        if not ms_entry:
            for shorter in [ref.rsplit("(", 1)[0], ref.split("(")[0]]:
                ms_entry = ms_map.get(shorter, {})
                if ms_entry:
                    break
        mm = re.search(r"\[(\d+)\]|\((\d+)\s*marks?\)", text, re.IGNORECASE)
        marks_qp = int(mm.group(1) or mm.group(2)) if mm else None
        records.append({
            "question_number":    ref,
            "question_type":      "structured",
            "question_text":      text,
            "mark_scheme_answer": ms_entry.get("answer", ""),
            "marks":              ms_entry.get("marks") or marks_qp,
        })

    def flush_part():
        nonlocal part_text
        if current_q and current_sub and current_part and part_text:
            _save(f"{current_q}({current_sub})({current_part})", " ".join(part_text))
        part_text = []

    def flush_sub():
        nonlocal sub_text
        if current_q and current_sub and sub_text:
            _save(f"{current_q}({current_sub})", " ".join(sub_text))
        sub_text = []

    def flush_q():
        nonlocal q_text
        if current_q and q_text:
            _save(current_q, " ".join(q_text))
        q_text = []

    for line in qp_text.split("\n"):
        line = line.strip()
        if not line or TOTAL.search(line) or re.fullmatch(r"\.{5,}", line):
            continue

        top_m = TOP_Q.match(line)
        if top_m:
            flush_part(); flush_sub(); flush_q()
            current_part = current_sub = None
            current_q = top_m.group(1)
            q_text = [top_m.group(2)]
            continue

        sub_m = SUB_Q.match(line)
        if sub_m and current_q:
            flush_part(); flush_sub()
            current_part = None
            current_sub  = sub_m.group(1)
            sub_text = [sub_m.group(2)] if sub_m.group(2) else []
            continue

        part_m = PART_Q.match(line)
        if part_m and current_q and current_sub:
            flush_part()
            current_part = part_m.group(1)
            part_text = [part_m.group(2)] if part_m.group(2) else []
            continue

        if current_part is not None:   part_text.append(line)
        elif current_sub is not None:  sub_text.append(line)
        elif current_q is not None:    q_text.append(line)

    flush_part(); flush_sub(); flush_q()
    return records


# ─────────────────────────────────────────────────────────────────────────────
#  TRAINING RECORD BUILDER
# ─────────────────────────────────────────────────────────────────────────────

def build_record(parsed, subject_name, subject_code, year, session, difficulty, paper_type, component):
    base = {
        "subject":      subject_name,
        "subject_code": subject_code,
        "year":         year,
        "session":      session,
        "difficulty":   difficulty,
        "paper_type":   paper_type,
        "component":    component,
        "source":       "IGCSE",
        **parsed,
    }
    if parsed["question_type"] == "mcq":
        opts  = parsed.get("options", {})
        lines = "\n".join(f"  {k}. {v}" for k, v in sorted(opts.items()))
        base["text"] = (
            f"### Subject: {subject_name}\n### Difficulty: {difficulty}\n"
            f"### Type: Multiple Choice\n\n"
            f"Question: {parsed['question_text']}\n\nOptions:\n{lines}\n\n"
            f"### Answer: {parsed.get('correct_answer','')}\n"
            f"### Explanation: {parsed.get('explanation','')}"
        )
    else:
        base["text"] = (
            f"### Subject: {subject_name}\n### Difficulty: {difficulty}\n"
            f"### Type: Structured\n### Marks: {parsed.get('marks') or '?'}\n\n"
            f"Question: {parsed['question_text']}\n\n"
            f"### Model Answer:\n{parsed.get('mark_scheme_answer','')}"
        )
    return base


# ─────────────────────────────────────────────────────────────────────────────
#  MAIN
# ─────────────────────────────────────────────────────────────────────────────

def main(dataset_root: str, output_dir: str, verbose: bool = False):
    root = Path(dataset_root)
    out  = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    all_r: list[dict] = []
    mcq_r: list[dict] = []
    str_r: list[dict] = []
    stats: dict       = {}

    for folder_name, (subject_name, subject_code) in SUBJECTS.items():
        subj_dir = root / folder_name
        if not subj_dir.exists():
            print(f"[SKIP] '{folder_name}' not found in {root}")
            continue

        print(f"\n{'='*60}\n  {subject_name}  ({subject_code})\n{'='*60}")
        st = {"mcq": 0, "structured": 0, "years": [], "sessions_found": []}
        stats[subject_name] = st

        for qp, ms, year, session, comp in find_pairs(subj_dir, verbose):
            ptype, diff = COMPONENT_INFO.get(comp, ("structured", "exam-style"))
            ms_ok = ms is not None and ms.exists()
            print(f"  → {year} {session} | paper {comp} | {ptype}"
                  + ("" if ms_ok else "  [no MS]"))

            qp_text = pdf_to_text(qp, verbose)
            ms_text = pdf_to_text(ms, verbose) if ms_ok else ""

            if not qp_text:
                print(f"    [WARN] Empty text — skipping {qp.name}")
                continue

            parsed = (parse_mcq(qp_text, ms_text) if ptype == "mcq"
                      else parse_structured(qp_text, ms_text))

            if year not in st["years"]:
                st["years"].append(year)
            sess_key = f"{year} {session}"
            if sess_key not in st["sessions_found"]:
                st["sessions_found"].append(sess_key)

            for p in parsed:
                rec = build_record(p, subject_name, subject_code,
                                   year, session, diff, ptype, comp)
                all_r.append(rec)
                if ptype == "mcq":
                    mcq_r.append(rec); st["mcq"] += 1
                else:
                    str_r.append(rec); st["structured"] += 1

            print(f"    Extracted {len(parsed)} questions")

    # ── Write outputs ─────────────────────────────────────────────────────────
    print(f"\n{'='*60}\nWriting output files...\n{'='*60}")

    def wj(records, path):
        with open(path, "w", encoding="utf-8") as f:
            for r in records:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        print(f"  ✓  {path.name:<45}  {len(records):>6,} records")

    wj(all_r, out / "questions.jsonl")
    wj(mcq_r, out / "questions_mcq.jsonl")
    wj(str_r, out / "questions_structured.jsonl")

    metadata = {
        "dataset_name": "igcse-past-papers",
        "description":  "IGCSE past paper questions and mark-scheme answers for AI model training.",
        "source":  "Cambridge Assessment International Education (CAIE)",
        "license": "cc-by-nc-4.0 — non-commercial educational use only",
        "subjects": {folder: {"name": n, "code": c} for folder, (n, c) in SUBJECTS.items()},
        "splits": {
            "train":      "questions.jsonl",
            "mcq":        "questions_mcq.jsonl",
            "structured": "questions_structured.jsonl",
        },
        "record_schema": {
            "text":               "Instruction-tuning formatted training string",
            "subject":            "Subject display name",
            "subject_code":       "CAIE 4-digit code",
            "year":               "Exam year e.g. '2023'",
            "session":            "Oct/Nov | May/Jun | Feb/Mar",
            "difficulty":         "basic | application | exam-style | practical",
            "paper_type":         "mcq | structured",
            "component":          "Paper component number e.g. '11', '42', '62'",
            "question_number":    "Question ref e.g. '1(a)(ii)'",
            "question_type":      "mcq | structured",
            "question_text":      "Cleaned question text",
            "correct_answer":     "(MCQ) Correct letter A–D",
            "options":            "(MCQ) Dict of A/B/C/D option texts",
            "explanation":        "(MCQ) Answer explanation",
            "mark_scheme_answer": "(Structured) Mark scheme model answer",
            "marks":              "(Structured) Marks available",
            "source":             "Always 'IGCSE'",
        },
        "difficulty_guide": {
            "basic":       "Paper 1 — MCQ, core knowledge recall",
            "application": "Paper 2 — short structured, apply knowledge",
            "exam-style":  "Paper 3/4 — extended theory, analysis",
            "practical":   "Paper 6 — alternative to practical",
        },
        "totals": {"all": len(all_r), "mcq": len(mcq_r), "structured": len(str_r)},
    }
    with open(out / "metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2, ensure_ascii=False)
    print("  ✓  metadata.json")

    full_stats = {
        "_totals": {"all": len(all_r), "mcq": len(mcq_r), "structured": len(str_r)},
        "per_subject": stats,
    }
    with open(out / "stats.json", "w", encoding="utf-8") as f:
        json.dump(full_stats, f, indent=2, ensure_ascii=False)
    print("  ✓  stats.json")

    print(f"\n{'='*60}\nDONE\n{'='*60}")
    print(f"  Total questions : {len(all_r):,}")
    print(f"  MCQ             : {len(mcq_r):,}")
    print(f"  Structured      : {len(str_r):,}")
    print(f"  Output folder   : {out.resolve()}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Extract IGCSE past papers to JSONL")
    ap.add_argument("--dataset", default="./dataset",
                    help="Root folder containing subject subfolders (default: ./dataset)")
    ap.add_argument("--output",  default="./output",
                    help="Output folder (default: ./output)")
    ap.add_argument("--verbose", action="store_true",
                    help="Show warnings and per-file debug info")
    args = ap.parse_args()
    main(args.dataset, args.output, args.verbose)