"""Reference implementation for the synthetic rock ultrasound task."""
import argparse
import json
import math
from pathlib import Path


def center(series):
    mean = math.fsum(series) / len(series)
    return [v - mean for v in series]


def first_match(signal, template, start, stop):
    """Return earliest acceptable template start, not the strongest echo."""
    ref = center(template)
    ref_energy = math.fsum(v * v for v in ref)
    width = len(ref)
    for i in range(start, min(stop, len(signal) - width + 1)):
        window = center(signal[i:i + width])
        energy = math.fsum(v * v for v in window)
        if math.sqrt(energy / width) < 0.05:
            continue
        dot = math.fsum(a * b for a, b in zip(window, ref))
        if abs(dot) / math.sqrt(ref_energy * energy) >= 0.97:
            return i
    return None


def solve(batch):
    baseline = {}
    rows = []
    records = sorted(batch["records"], key=lambda r: (r["specimen"], r["step"]))
    for r in records:
        name = r["specimen"]
        row = dict(specimen=name, step=r["step"], status="no_signal",
                   index=None, velocity_m_s=None, change_pct=None)
        rows.append(row)
        index = first_match(r["samples"], batch["template"], *batch["gate"])
        if index is None:
            continue
        row["index"] = index
        tof = index * batch["dt_us"] - batch["delay_us"]
        if tof <= 0:
            row["status"] = "bad_time"
            continue
        velocity = 1000 * (r["length_mm"] - r["shortening_mm"]) / tof
        initial = baseline.setdefault(name, velocity)
        row.update(status="ok", velocity_m_s=velocity,
                   change_pct=100 * (velocity / initial - 1))
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = json.loads(args.input.read_text(encoding="utf-8"))
    args.output.write_text(json.dumps(solve(data), indent=2, allow_nan=False) + "\n",
                           encoding="utf-8")
