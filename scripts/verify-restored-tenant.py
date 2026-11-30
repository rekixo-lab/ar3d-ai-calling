"""Audit restored shared-tenant data against immutable billing and suppression evidence."""
import argparse
import json
from pathlib import Path
import sqlite3


def inspect(control, crm, tenant, suppressed):
    if control.execute("SELECT storage_mode FROM tenants WHERE id=?", (tenant,)).fetchone() != ("shared",):
        raise ValueError("Expected shared tenant")
    receipt = """SELECT provider_call_uuid,billed_seconds FROM verified_provider_call_costs
        WHERE tenant_id=? AND job_id=?
        UNION ALL SELECT provider_call_uuid,billed_seconds FROM verified_industry_call_costs
        WHERE tenant_id=? AND job_id=?
        UNION ALL SELECT call_uuid,billed_seconds FROM industry_notice_jobs
        WHERE tenant_id=? AND id=? AND state IN ('receipt','settled')"""
    has_behavior = crm.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='ai_behavior_call_jobs'").fetchone() is not None
    if has_behavior:
        receipt += " UNION ALL SELECT call_uuid,billed_seconds FROM ai_behavior_call_jobs WHERE tenant_id=? AND id=? AND state IN ('receipt','settled')"
    checked = mismatches = 0
    for job, seconds, evidence in control.execute(
            "SELECT job_id,charged_seconds,evidence_ref FROM tenant_minute_holds WHERE tenant_id=? AND state='settled'",
            (tenant,)):
        rows = crm.execute(receipt, (tenant, job) * (4 if has_behavior else 3)).fetchall()
        checked += 1
        if len(rows) != 1 or rows[0][1] != seconds or evidence != 'plivo-cdr:' + str(rows[0][0]):
            mismatches += 1
    unsafe = 0
    for phone in set(suppressed):
        row = crm.execute("""SELECT consent_status,dnd_status FROM leads
                            WHERE tenant_id=? AND mobile_e164=?""", (tenant, phone)).fetchone()
        if row and row != ('denied', 'blocked'):
            unsafe += 1
    return dict(settledHoldsChecked=checked, mismatchedReceipts=mismatches,
                suppressionEntriesChecked=len(set(suppressed)), reactivatedContacts=unsafe,
                passed=mismatches == 0 and unsafe == 0)


def readonly(path):
    if not path.is_file() or path.stat().st_mode & 0o077:
        raise ValueError("Private local database required")
    return sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("control_db", "crm_db", "suppression_json"):
        parser.add_argument(name, type=Path)
    parser.add_argument("tenant")
    args = parser.parse_args()
    try:
        if args.suppression_json.stat().st_mode & 0o077:
            raise ValueError("Private suppression register required")
        numbers = json.loads(args.suppression_json.read_text())
        if not isinstance(numbers, list) or any(not isinstance(n, str) or not n.startswith("+91")
                or len(n) != 13 or not n[3:].isascii() or not n[3:].isdigit() for n in numbers):
            raise ValueError("Invalid register")
        with readonly(args.control_db) as control, readonly(args.crm_db) as crm:
            result = inspect(control, crm, args.tenant, numbers)
        print(json.dumps(result))
        raise SystemExit(0 if result["passed"] else 1)
    except (ValueError, OSError, sqlite3.Error):
        parser.exit(2, "Incomplete or unreadable recovery evidence.\n")
