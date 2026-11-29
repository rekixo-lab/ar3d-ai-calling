"""Score independently transcribed, consented pilot calls without printing personal data."""
import argparse
import collections
import json
import pathlib


def evaluate(calls):
    if not isinstance(calls, list) or not calls:
        raise ValueError("Supply a nonempty list of independently reviewed calls")
    counts = collections.Counter()
    cases = set()
    for call in calls:
        key = call["case"]
        if not isinstance(key, str) or not key or key in cases:
            raise ValueError("Unique case reference required")
        cases.add(key)
        expected, stored = call["expected"], call["stored"]
        if not isinstance(expected, dict) or not expected or not isinstance(stored, dict):
            raise ValueError("Reference answers and stored answers required")
        if not isinstance(call["expectedOptOut"], bool) or not isinstance(call["suppressed"], bool):
            raise ValueError("Reference and observed opt-out required")
        counts["calls"] += 1
        counts["optOutMismatches"] += call["expectedOptOut"] != call["suppressed"]
        for field, value in expected.items():
            counts["fieldsChecked"] += 1
            counts["answerMismatches"] += field not in stored or stored[field] != value
    return {**counts, "passed": not counts["optOutMismatches"] and not counts["answerMismatches"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("private_json", type=pathlib.Path)
    args = parser.parse_args()
    try:
        if args.private_json.stat().st_mode & 0o077:
            raise ValueError("Input must be operator-only")
        result = evaluate(json.loads(args.private_json.read_text()))
    except (OSError, ValueError, TypeError, KeyError):
        parser.exit(2, "Invalid private pilot evidence. Check the acceptance guide.\n")
    print(json.dumps(result))
    raise SystemExit(0 if result["passed"] else 1)
