"""Write brightline-ap/docs/chapter-25/ from the book's chapter pages, as text for the coding agents.

    python3 -I sync_docs.py <book>/knowledge/building-ai-workers/prompts-and-structured-output [<a brightline-ap> ...]

The files: overview.md, one 25.N.md per lesson (25.1 to 25.11) and README.md. Each page loses its front
matter, figures, footnotes, link targets and editor comments. Run it again after any change to the chapter's
pages. It writes a file only when its text changes. With no folder given, it writes the kit's and the
reference end state's.
"""
import pathlib
import re
import sys

if len(sys.argv) < 2:
    sys.exit(__doc__)
PAGES = pathlib.Path(sys.argv[1])
HERE = pathlib.Path(__file__).resolve().parent
ROOTS = [pathlib.Path(a) for a in sys.argv[2:]] or [HERE.parents[1] / "labs/brightline-lab-ch25/brightline-ap", HERE / "end-state/brightline-ap"]
CHAPTER = "25"
if not (PAGES / "overview.md").is_file():
    sys.exit(f"sync_docs: {PAGES} is not the chapter's folder (no overview.md)")


def body(p):
    t = p.read_text(encoding="utf-8"); fm, b = t[4:].split("\n---\n", 1)
    title = re.search(r"^title: [\"']?(.*?)[\"']?$", fm, re.M).group(1)
    b = re.sub(r"<!--.*?-->\n?", "", b, flags=re.S)                    # editor and figure comments go
    b = re.sub(r"^!\[.*\]\(.*\)\s*$\n?", "", b, flags=re.M)            # figures go; their captions stay
    b = re.sub(r"^\[\^[\w-]+\]:.*$\n?", "", b, flags=re.M)             # footnote definitions go
    b = re.sub(r"\[\^[\w-]+\]", "", b)                                  # and their markers
    b = re.sub(r"(?<!!)\[([^\]]+)\]\([^)]+\)", r"\1", b)               # links become their words
    return title, re.sub(r"\n{3,}", "\n\n", b).strip() + "\n"


lessons = []
for p in PAGES.glob("*.md"):
    m = re.search(r'^concepts: \[\s*"(\d+)\.(\d+)"\s*\]', p.read_text(encoding="utf-8"), re.M)  # one concept: a lesson
    if m:
        assert m.group(1) == CHAPTER, p
        lessons.append((int(m.group(2)), p))
assert sorted(n for n, _ in lessons) == list(range(1, 12)), f"expected 25.1 to 25.11, found {sorted(n for n, _ in lessons)}"
HEAD = f"From *The AI Agent Factory*, Chapter {CHAPTER}, for the coding agents working in this repository. The chapter itself is the source.\n\n"
out, docs = {}, []
title, b = body(PAGES / "overview.md")
out["overview.md"] = HEAD + f"# {title}\n\n" + b
docs.append(("overview.md", f"Chapter {CHAPTER}'s overview"))
for n, p in sorted(lessons):
    title, b = body(p)
    out[f"{CHAPTER}.{n}.md"] = HEAD + f"# {title}\n\n" + b
    docs.append((f"{CHAPTER}.{n}.md", title))
out["README.md"] = "\n".join([
    f"# Chapter {CHAPTER}, as text for coding agents", "",
    f'When a prompt says "Read {CHAPTER}.3", open `{CHAPTER}.3.md`. These files are the chapter\'s overview and concepts, copied as text. '
    "The lab's steps are in `LAB.md`, beside this repository, and the answer keys are not in the repository at all.", "",
    "| File | What it is |", "| --- | --- |"] + [f"| `{f}` | {t} |" for f, t in docs]) + "\n"

for root in ROOTS:
    if not root.is_dir():
        print(f"sync_docs: skipped, not there: {root}"); continue
    target_dir = root / "docs/chapter-25"; target_dir.mkdir(parents=True, exist_ok=True)
    changed = []
    for name, text in out.items():
        target = target_dir / name
        if not target.exists() or target.read_text(encoding="utf-8") != text:
            target.write_text(text, encoding="utf-8"); changed.append(name)
    print(f"sync_docs: {target_dir}: {len(out)} files, {len(changed)} changed")
