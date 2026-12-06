"""
upload_dataset.py  (fixed — batch upload, no rate limit issues)
===============================================================
Uploads the IGCSE/LGCSE dataset to HuggingFace in large batches
instead of one file per commit.

Usage:
    python upload_dataset.py --token hf_xxxxx

Optional flags:
    --repo     phinniaspp/igcse-past-papers   (default)
    --output   ./output                        (JSONL/JSON files)
    --pdfs     ./dataset                       (PDF source folder)
    --skip-pdfs                                (skip PDF upload, only upload JSONL)
    --private                                  (make repo private)
"""

import os
import sys
import time
import argparse
import tempfile
import shutil
from pathlib import Path

try:
    from huggingface_hub import HfApi, create_repo
except ImportError:
    raise SystemExit("Run:  pip install huggingface_hub")


# ── Helpers ───────────────────────────────────────────────────────────────────

def sizeof_fmt(num_bytes):
    for unit in ["B", "KB", "MB", "GB"]:
        if num_bytes < 1024:
            return f"{num_bytes:.1f} {unit}"
        num_bytes /= 1024
    return f"{num_bytes:.1f} TB"


def collect_files(root: Path, extensions: list[str]) -> list[Path]:
    files = []
    for ext in extensions:
        files.extend(root.rglob(f"*{ext}"))
    return sorted(files)


# ── Main upload logic ─────────────────────────────────────────────────────────

def upload(token: str, repo_id: str, output_dir: str, pdf_root: str,
           skip_pdfs: bool, private: bool):

    api = HfApi(token=token)

    # ── 1. Ensure repo exists ─────────────────────────────────────────────────
    print(f"\n{'='*60}")
    print(f"  Repo  : {repo_id}")
    print(f"  Public: {not private}")
    print(f"{'='*60}")

    try:
        create_repo(repo_id=repo_id, repo_type="dataset",
                    private=private, token=token, exist_ok=True)
        print("✓ Repo ready\n")
    except Exception as e:
        print(f"[WARN] create_repo: {e}")

    # ── 2. Upload JSONL / JSON files (single commit) ──────────────────────────
    out_path = Path(output_dir)
    data_files = collect_files(out_path, [".jsonl", ".json", ".md"])

    if data_files:
        print(f"Uploading {len(data_files)} data/metadata files in one commit...")
        total_size = sum(f.stat().st_size for f in data_files)
        print(f"  Total size: {sizeof_fmt(total_size)}")

        # Build a temp staging folder that mirrors desired HF repo layout
        # All JSONL/JSON go to root of the repo
        with tempfile.TemporaryDirectory() as staging:
            staging_path = Path(staging)
            for f in data_files:
                dest = staging_path / f.name
                shutil.copy2(f, dest)
                print(f"  + {f.name}  ({sizeof_fmt(f.stat().st_size)})")

            api.upload_folder(
                folder_path=staging,
                repo_id=repo_id,
                repo_type="dataset",
                commit_message="Upload dataset files (JSONL + metadata)",
                ignore_patterns=["*.tmp"],
            )
        print("✓ Data files uploaded (1 commit)\n")
    else:
        print(f"[WARN] No data files found in {out_path}\n")

    # ── 3. Upload PDFs in batches ─────────────────────────────────────────────
    if skip_pdfs:
        print("Skipping PDF upload (--skip-pdfs flag set)")
        return

    pdf_path = Path(pdf_root)
    if not pdf_path.exists():
        print(f"[WARN] PDF root not found: {pdf_path}  — skipping PDF upload")
        return

    all_pdfs = collect_files(pdf_path, [".pdf"])
    if not all_pdfs:
        print("[WARN] No PDFs found — skipping")
        return

    total_pdf_size = sum(f.stat().st_size for f in all_pdfs)
    print(f"Uploading {len(all_pdfs)} PDFs  ({sizeof_fmt(total_pdf_size)} total)")
    print("Strategy: batch by subject folder → 1 commit per subject\n")

    # Group PDFs by their top-level subject folder
    # e.g.  dataset/Accounting_0452/2022/xxx.pdf  → group = "Accounting_0452"
    subject_groups: dict[str, list[Path]] = {}
    for pdf in all_pdfs:
        # relative path from pdf_root
        rel = pdf.relative_to(pdf_path)
        subject_key = rel.parts[0]  # first subfolder = subject
        subject_groups.setdefault(subject_key, []).append(pdf)

    total_subjects = len(subject_groups)

    for idx, (subject, files) in enumerate(sorted(subject_groups.items()), 1):
        subj_size = sum(f.stat().st_size for f in files)
        print(f"[{idx}/{total_subjects}] {subject}  —  {len(files)} files  ({sizeof_fmt(subj_size)})")

        # Stage subject folder preserving subfolder structure under pdfs/
        with tempfile.TemporaryDirectory() as staging:
            staging_path = Path(staging)
            for pdf in files:
                rel = pdf.relative_to(pdf_path)
                dest = staging_path / "pdfs" / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(pdf, dest)

            api.upload_folder(
                folder_path=str(staging_path),
                repo_id=repo_id,
                repo_type="dataset",
                commit_message=f"Upload PDFs: {subject}",
                ignore_patterns=["*.tmp"],
            )

        print(f"  ✓ Committed  ({idx}/{total_subjects})")

        # HF allows 128 commits/hour. With ~7 subjects we're well within limit.
        # Add a small pause between commits to be safe.
        if idx < total_subjects:
            time.sleep(3)

    print(f"\n{'='*60}")
    print("UPLOAD COMPLETE")
    print(f"{'='*60}")
    print(f"  Dataset : https://huggingface.co/datasets/{repo_id}")
    print(f"  PDFs    : {len(all_pdfs)} files uploaded")
    print(f"  Data    : {len(data_files)} JSONL/JSON files uploaded")


# ── CLI ───────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Upload IGCSE dataset to HuggingFace (batch mode)"
    )
    parser.add_argument("--token",     required=True,
                        help="HuggingFace write token (hf_xxx)")
    parser.add_argument("--repo",      default="phinniaspp/igcse-past-papers",
                        help="HF dataset repo ID  (default: phinniaspp/igcse-past-papers)")
    parser.add_argument("--output",    default="./output",
                        help="Folder containing JSONL/JSON/README files  (default: ./output)")
    parser.add_argument("--pdfs",      default="./dataset",
                        help="Root folder containing subject/year PDF subfolders  (default: ./dataset)")
    parser.add_argument("--skip-pdfs", action="store_true",
                        help="Only upload JSONL files, skip PDFs")
    parser.add_argument("--private",   action="store_true",
                        help="Make the HF repo private")
    args = parser.parse_args()

    upload(
        token=args.token,
        repo_id=args.repo,
        output_dir=args.output,
        pdf_root=args.pdfs,
        skip_pdfs=args.skip_pdfs,
        private=args.private,
    )