"""Run every Python test root; unittest discovery does not recurse into all of them."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def main() -> int:
    for start in (".", "tests", "modules/tests"):
        print(f"\nRunning Python tests in {start}", flush=True)
        result = subprocess.run(
            [sys.executable, "-m", "unittest", "discover", "-s", start, "-p", "test_*.py", "-q"],
            cwd=ROOT,
            check=False,
        )
        if result.returncode:
            return result.returncode
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
