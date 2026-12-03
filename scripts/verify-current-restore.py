"""Full-schema and paired-store validation of two decrypted D1 exports.
No network, files created from customer data, provider calls, or live restore.
Inputs are length-prefixed SQL buffers on stdin, not arguments or logs.
"""
import hashlib
import json
import pathlib
import re
import sqlite3
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
MAX = 64 * 1024 * 1024

# Allow standard SQL export statements, but forbid opening other databases,
# loading extensions, file helpers, virtual tables and unsafe PRAGMAs.
def authorize(action, first, second, database, trigger):
    if action in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH, sqlite3.SQLITE_CREATE_VTABLE):
        return sqlite3.SQLITE_DENY
    if action == sqlite3.SQLITE_FUNCTION and (second or "").lower() in {
        "load_extension", "readfile", "writefile", "fts3_tokenizer"
    }:
        return sqlite3.SQLITE_DENY
    if action == sqlite3.SQLITE_PRAGMA and (first or "").lower() not in {
        "foreign_keys", "defer_foreign_keys", "integrity_check", "foreign_key_check",
        "table_info", "foreign_key_list", "index_list", "index_xinfo"
    }:
        return sqlite3.SQLITE_DENY
    return sqlite3.SQLITE_OK


def connect():
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA temp_store=MEMORY")
    db.enable_load_extension(False)
    return db


def schema(db):
    # SQLite canonicalizes CREATE and IF NOT EXISTS. Tokenize strings and
    # quoted identifiers intact; do not strip meaningful string whitespace.
    token = re.compile(r"(?s)--[^\n]*|/\*.*?\*/|'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|[A-Za-z_][A-Za-z_0-9]*|\d+|[^\s]")
    def canonical(sql):
        return tuple((t[1:-1].lower() if t.startswith('"') and re.fullmatch(r'"[A-Za-z_][A-Za-z_0-9]*"', t) else t if t.startswith(("'", '"')) else t.lower())
                     for t in token.findall(sql)
                     if not t.startswith(("--", "/*")))
    return {(kind, name): canonical(sql) for kind, name, sql in db.execute(
        "SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL "
        "AND substr(name,1,7)<>'sqlite_' AND name NOT IN ('_cf_KV','d1_migrations')")}


def current_schema(kind):
    # sqlite3.Connection.__exit__ commits/rolls back but does not close.
    # Use explicit ownership so the finally block closes exactly once and
    # never lets __exit__ touch an already-closed in-memory connection.
    db = connect()
    try:
        db.execute("PRAGMA foreign_keys=ON")
        for path in sorted((ROOT / "migrations" / kind).glob("*.sql")):
            db.executescript(path.read_text(encoding="utf-8"))
        return schema(db)
    finally:
        db.close()


def load_dump(kind, sql):
    db = connect()
    try:
        db.set_authorizer(authorize)
        db.executescript(sql)
        return db, schema_status(kind, db)
    except Exception:
        db.close()
        raise


def schema_status(kind, db):
    expected, actual = current_schema(kind), schema(db)
    missing = len(set(expected) - set(actual))
    changed = sum(actual.get(k) != v for k, v in expected.items() if k in actual)
    # Compatibility with installations migrated before 56c8314. Hash the
    # entire ordered set of (type, name, canonical DDL) from the five
    # retired migrations at 56c8314^; any partial or modified set fails.
    historical = {
        "control": "6ac534d810a70231d1eafe388c19b0b25e19daf851068795eccde34651782731",
        "crm": "cb81e5dfbecd483d87f694c4e348cbf1bb3d7b308aa5a463e84bbdaac50c269b",
    }
    extra = sorted((k, actual[k]) for k in actual.keys() - expected.keys())
    digest = hashlib.sha256(json.dumps(extra, separators=(",", ":")).encode()).hexdigest()
    unexpected = 0 if digest == historical[kind] else len(extra)
    integrity = db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
    foreign_keys = db.execute("PRAGMA foreign_key_check").fetchone() is None
    status = dict(requiredObjects=len(expected), missingObjects=missing,
                  changedObjects=changed, unexpectedObjects=unexpected,
                  integrity=integrity, foreignKeys=foreign_keys,
                  passed=missing == changed == unexpected == 0 and integrity and foreign_keys)
    return status


def handoff_pair_mismatches(control, crm):
    """Validate both directions of historical handoff evidence across stores.

    Review expiry or later staff revocation does not erase historical billing.
    Intermediate receipt/unused states may span a legitimate interrupted
    cross-store settlement; a settled attempt cannot lack its matching hold.
    """
    bad_scope = bad_funding = 0
    attempts = crm.execute("""SELECT a.tenant_id,a.job_id,a.id,a.session_id,
        a.route_revision,a.primary_uuid,a.staff_uuid,a.state,a.created_at,
        a.deadline,a.reserved_seconds,a.billed_seconds,
        j.session_id,j.provider_account_id,j.caller,j.destination,j.lead_id,
        j.call_uuid
        FROM ai_handoff_attempts a LEFT JOIN ai_behavior_call_jobs j
        ON j.tenant_id=a.tenant_id AND j.id=a.job_id""")
    for (tid, job, attempt, session, revision, primary, staff, state, created,
         deadline, reserved, billed, job_session, account, caller, destination,
         lead, job_call) in attempts:
        route = control.execute("""SELECT state,created_at,expires_at,staff_number
            FROM ai_handoff_routes WHERE tenant_id=? AND revision=?""",
            (tid, revision)).fetchone()
        source = control.execute("""SELECT tenant_id,job_id,provider_call_id,
            provider_account_id,caller,destination,lead_id FROM scripted_phone_pilots
            WHERE id=?""", (session,)).fetchone()
        scope_ok = (
            job_session == session and
            (job_call is None or job_call == primary) and
            source == (tid, job, primary, account, caller, destination, lead) and
            route is not None and route[0] == "approved" and
            route[1] <= created < deadline <= route[2] and
            route[3] not in (caller, destination)
        )
        if not scope_ok:
            bad_scope += 1
        hold = control.execute("""SELECT state,reserved_seconds,charged_seconds,evidence_ref
            FROM tenant_minute_holds WHERE tenant_id=? AND job_id=?""",
            (tid, attempt)).fetchone()
        reservation = control.execute("""SELECT reserved_seconds FROM provider_cost_reservations
            WHERE tenant_id=? AND job_id=?""", (tid, attempt)).fetchone()
        # Both records are atomically created by the reservation trigger.
        # A definitively unsubmitted/released claim may have never reserved.
        if hold is None:
            valid = reservation is None and state in ("claiming", "unused", "released")
        elif reservation != (reserved,) or hold[1] != reserved:
            valid = False
        else:
            held = hold == ("held", reserved, None, None)
            released = hold == ("released", reserved, 0, "handoff-no-submission:" + attempt)
            settled = staff is not None and billed is not None and hold == (
                "settled", reserved, billed, "plivo-cdr:" + staff)
            valid = {
                "claiming": held,
                "offered": held,
                "unused": held or released,
                "released": released,
                "receipt": held or settled,
                "settled": settled,
            }.get(state, False)
        if not valid:
            bad_funding += 1
    return bad_scope, bad_funding


def paired(control, crm, dedicated_tenant=None):
    tenants = dict(control.execute("SELECT id,storage_mode FROM tenants"))
    eligible = {tid for tid, mode in tenants.items() if mode == "shared"} if dedicated_tenant is None else {dedicated_tenant}
    # Every tenant-scoped CRM table must belong to a known shared tenant.
    # Count only; never include the ID, phone, amount or record in the report.
    bad_scope = 0
    for (kind, table) in schema(crm):
        if kind != "table":
            continue
        quoted = '"' + table.replace('"', '""') + '"'
        if "tenant_id" not in {x[1] for x in crm.execute("PRAGMA table_info(" + quoted + ")")}:
            continue
        bad_scope += sum(n for tid, n in crm.execute(
            "SELECT tenant_id,COUNT(*) FROM " + quoted + " GROUP BY tenant_id")
            if tid not in eligible)
    receipt_sql = """SELECT provider_call_uuid,billed_seconds FROM verified_provider_call_costs
        WHERE tenant_id=? AND job_id=?
        UNION ALL SELECT provider_call_uuid,billed_seconds FROM verified_industry_call_costs
        WHERE tenant_id=? AND job_id=?
        UNION ALL SELECT call_uuid,billed_seconds FROM industry_notice_jobs
        WHERE tenant_id=? AND id=? AND state IN ('receipt','settled')
        UNION ALL SELECT call_uuid,billed_seconds FROM ai_behavior_call_jobs
        WHERE tenant_id=? AND id=? AND state IN ('receipt','settled')
        UNION ALL SELECT staff_uuid,billed_seconds FROM ai_handoff_attempts
        WHERE tenant_id=? AND id=? AND state IN ('receipt','settled')"""
    mismatched = checked = 0
    for tid, job, seconds, evidence in control.execute(
            "SELECT tenant_id,job_id,charged_seconds,evidence_ref FROM tenant_minute_holds WHERE state='settled'"):
        if tid not in eligible:
            continue
        checked += 1
        rows = crm.execute(receipt_sql, (tid, job) * 5).fetchall()
        if len(rows) != 1 or rows[0][1] != seconds or evidence != "plivo-cdr:" + str(rows[0][0]):
            mismatched += 1
    # An immutable ledger's previous balance must match the preceding entry.
    broken_ledger = control.execute("""SELECT COUNT(*) FROM (
      SELECT previous_seconds,COALESCE(LAG(balance_seconds) OVER
      (PARTITION BY tenant_id ORDER BY sequence),0) AS expected FROM tenant_minute_ledger)
      WHERE previous_seconds<>expected""").fetchone()[0]
    committed = control.execute("""SELECT COUNT(*) FROM (
      SELECT h.tenant_id,SUM(CASE WHEN h.state='held' THEN h.reserved_seconds ELSE h.charged_seconds END) AS used,
      COALESCE((SELECT l.balance_seconds FROM tenant_minute_ledger l
      WHERE l.tenant_id=h.tenant_id ORDER BY l.sequence DESC LIMIT 1),0) AS balance
      FROM tenant_minute_holds h GROUP BY h.tenant_id) WHERE used>balance""").fetchone()[0]
    mismatched_erasures = 0
    for tid, lead, phone, case, completed in control.execute(
            "SELECT tenant_id,lead_id,mobile_e164,case_ref,completed_at FROM customer_erasure_cases"):
        if tid not in eligible:
            continue
        r = crm.execute("""SELECT mobile_e164,case_ref FROM customer_erasure_receipts
                        WHERE tenant_id=? AND lead_id=?""", (tid, lead)).fetchone()
        # Open cases may intentionally not yet have a receipt, but if one
        # exists it must match. Completed cases require the receipt.
        if (completed is not None and r != (phone, case)) or (r is not None and r != (phone, case)):
            mismatched_erasures += 1
    for tid, lead, phone, case in crm.execute(
            "SELECT tenant_id,lead_id,mobile_e164,case_ref FROM customer_erasure_receipts"):
        if control.execute("""SELECT 1 FROM customer_erasure_cases
               WHERE tenant_id=? AND lead_id=? AND mobile_e164=? AND case_ref=?""",
               (tid, lead, phone, case)).fetchone() is None:
            mismatched_erasures += 1
    reactivated = crm.execute("""SELECT COUNT(*) FROM leads l WHERE
      EXISTS(SELECT 1 FROM customer_erasure_receipts e WHERE e.tenant_id=l.tenant_id
      AND (e.lead_id=l.id OR e.mobile_e164=l.mobile_e164))
      OR (EXISTS(SELECT 1 FROM lead_opt_out_events e WHERE e.tenant_id=l.tenant_id
      AND e.lead_id=l.id) AND (l.consent_status<>'denied' OR l.dnd_status<>'blocked'))""").fetchone()[0]
    handoff_scope, handoff_funding = handoff_pair_mismatches(control, crm)
    return dict(sharedScopeMismatches=bad_scope, settledHoldsChecked=checked,
                handoffScopeMismatches=handoff_scope, handoffFundingMismatches=handoff_funding,
                mismatchedReceipts=mismatched, brokenLedgerLinks=broken_ledger,
                overcommittedWallets=committed, erasureEvidenceMismatches=mismatched_erasures,
                reactivatedContacts=reactivated,
                passed=not any((bad_scope,mismatched,broken_ledger,committed,mismatched_erasures,reactivated,handoff_scope,handoff_funding)))


def verify_pair(control_sql, crm_sql):
    control, c = load_dump("control", control_sql)
    try:
        crm, r = load_dump("crm", crm_sql)
        try:
            evidence = paired(control, crm) if c["passed"] and r["passed"] else None
            return dict(control=c, crm=r, paired=evidence,
                        passed=bool(evidence and evidence["passed"]),
                        currentProductionRestored=False,
                        independentSuppressionReplayRequired=True,
                        dedicatedTenantRecoveryRequired=True,
                        r2ObjectsVerified=False)
        finally:
            crm.close()
    finally:
        control.close()


def read_part(stream):
    raw = stream.read(4)
    if len(raw) != 4:
        raise ValueError("Invalid backup frame")
    length = struct.unpack(">I", raw)[0]
    if not 1 <= length <= MAX:
        raise ValueError("Invalid backup part")
    b = stream.read(length)
    if len(b) != length:
        raise ValueError("Invalid backup part")
    return b.decode("utf-8")


if __name__ == "__main__":
    try:
        stream = sys.stdin.buffer
        c, r = read_part(stream), read_part(stream)
        if stream.read(1):
            raise ValueError("Trailing data")
        result = verify_pair(c, r)
        print(json.dumps(result, separators=(",", ":")))
        sys.exit(0 if result["passed"] else 1)
    except (ValueError, sqlite3.Error, OSError, UnicodeError):
        print('{"passed":false,"error":"restore_evidence_incomplete"}')
        sys.exit(1)
