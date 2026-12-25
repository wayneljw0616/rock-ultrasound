"""Check submitted JSON only. No candidate code is imported or run."""
import argparse
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def compare(got, expected):
    if not isinstance(got, list) or len(got) != len(expected):
        raise ValueError(f"Expected {len(expected)} rows")
    for i, (row, gold) in enumerate(zip(got, expected)):
        if not isinstance(row, dict) or set(row) != set(gold):
            raise ValueError(f"Row {i}: unexpected schema")
        for key, target in gold.items():
            value = row[key]
            if target is not None and key in ("velocity_m_s", "change_pct"):
                valid = (type(value) in (float, int) and math.isfinite(value)
                         and abs(value - target) <= 1e-5)
            else:
                valid = type(value) is type(target) and value == target
            if not valid:
                raise ValueError(f"Row {i}, {key}: expected {target!r}, got {value!r}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--expected", type=Path, default=ROOT / "expected.json")
    args = parser.parse_args()
    try:
        expected = json.loads(args.expected.read_text(encoding="utf-8"))
        got = json.loads(args.output.read_text(encoding="utf-8"))
        compare(got, expected)
    except (OSError, ValueError, OverflowError, RecursionError) as exc:
        print(f"FAIL: {exc}")
        raise SystemExit(1)
    print(f"PASS: {len(got)} records")
