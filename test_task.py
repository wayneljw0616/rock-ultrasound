"""Analytic fixtures and end-to-end checks using only the Python standard library."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from solution import first_match, solve
from verify import compare

ROOT = Path(__file__).resolve().parent
REF = [0, 1, -2, 1, 0]


class RockTests(unittest.TestCase):
    def test_sample_cli_and_checker(self):
        with TemporaryDirectory() as tmp:
            result = Path(tmp) / "result.json"
            subprocess.run([sys.executable, "solution.py", "sample.json", result],
                           cwd=ROOT, check=True)
            subprocess.run([sys.executable, "verify.py", result], cwd=ROOT, check=True)

    def test_reversed_polarity_with_offset(self):
        x = [2] * 12 + [2 - 0.5 * v for v in REF]
        self.assertEqual(first_match(x, REF, 0, len(x)), 12)

    def test_first_not_largest(self):
        x = [0] * 3 + [0.3 * v for v in REF] + [0] * 5 + REF
        self.assertEqual(first_match(x, REF, 0, len(x)), 3)

    def test_gate_excludes_stop_but_includes_start(self):
        x = [0] * 3 + REF
        self.assertIsNone(first_match(x, REF, 0, 3))
        self.assertEqual(first_match(x, REF, 3, 4), 3)

    def test_flat_weak_and_truncated(self):
        for signal in ([5] * 15, [v * 0.008 for v in REF], REF[:-1]):
            with self.subTest(signal=signal):
                self.assertIsNone(first_match(signal, REF, 0, 15))

    def test_rms_at_threshold(self):
        self.assertEqual(first_match([0.05, -0.05], [1, -1], 0, 1), 0)

    def test_above_amplitude_below_correlation(self):
        self.assertIsNone(first_match([1, 1, 0, -1, -1], REF, 0, 1))

    def test_analytic_baseline(self):
        batch = dict(dt_us=0.25, delay_us=2, gate=[0, 150], template=REF)
        def record(step, idx, length):
            return dict(specimen="Z", step=step, length_mm=100,
                        shortening_mm=100-length, samples=[0] * idx + REF)
        batch["records"] = [record(7, 108, 98), record(5, 88, 99), record(1, 4, 100)]
        bad, first, last = solve(batch)
        self.assertEqual((bad["status"], bad["index"]), ("bad_time", 4))
        self.assertIsNone(bad["velocity_m_s"])
        self.assertAlmostEqual(first["velocity_m_s"], 4950)
        self.assertAlmostEqual(first["change_pct"], 0)
        self.assertAlmostEqual(last["velocity_m_s"], 3920)
        self.assertAlmostEqual(last["change_pct"], -100 * 1030 / 4950)

    def test_reject_bad_output(self):
        gold = json.loads((ROOT / "expected.json").read_text(encoding="utf-8"))
        for bad in (gold[::-1], gold[1:], [{}] + gold[1:]):
            with self.assertRaises(ValueError):
                compare(bad, gold)
        for key, value in (("step", False), ("velocity_m_s", float("nan")),
                           ("velocity_m_s", 4999), ("index", 74), ("change_pct", None)):
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                compare([dict(gold[0], **{key: value})] + gold[1:], gold)


if __name__ == "__main__":
    unittest.main()
