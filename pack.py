#!/usr/bin/env python3
"""Pack every script directory under scripts/ into dist/<name>.scripting."""

import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCRIPTS_DIR = ROOT / "scripts"
DIST_DIR = ROOT / "dist"


def pack_script(script_dir: Path, out_file: Path) -> None:
    out_file.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_file, "w", zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(script_dir):
            dirs[:] = sorted(d for d in dirs if not d.startswith("."))
            for filename in sorted(files):
                if filename.startswith("."):
                    continue
                full_path = Path(root) / filename
                rel_path = full_path.relative_to(script_dir)
                zf.write(full_path, rel_path.as_posix())


def main() -> None:
    if not SCRIPTS_DIR.is_dir():
        return
    for entry in sorted(SCRIPTS_DIR.iterdir()):
        if entry.is_dir() and (entry / "script.json").is_file():
            out_file = DIST_DIR / f"{entry.name}.scripting"
            pack_script(entry, out_file)
            print(f"Packed: {out_file.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
