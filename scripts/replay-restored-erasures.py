"""Build isolated SQLite restore copies with current, independently retained erasure decisions."""
import argparse
from contextlib import closing
from pathlib import Path
import os
import shutil
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CASE_FIELDS = "tenant_id,lead_id,case_ref,mobile_e164,lead_version,actor,opened_at,completed_at"


def private_db(path):
    path = Path(path).resolve()
    if not path.is_file() or path.stat().st_mode & 0o077 or path.is_relative_to(ROOT):
        raise ValueError("Private offline input required")
    return sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)


def replay(control, crm, current):
    control.executescript((ROOT / "migrations/control/0040_customer_erasure.sql").read_text())
    crm.executescript((ROOT / "migrations/crm/0032_customer_erasure.sql").read_text())
    cases = {row[:2]: row for row in current.execute("SELECT " + CASE_FIELDS + " FROM customer_erasure_cases")}
    for baseline in control.execute("SELECT " + CASE_FIELDS + " FROM customer_erasure_cases"):
        latest = cases.get(baseline[:2])
        if not latest or latest[:-1] != baseline[:-1] or (baseline[-1] and latest[-1] != baseline[-1]):
            raise ValueError("Restored case contradicts the independent register")
    for db, table in [(control, "customer_erasure_cases"), (crm, "customer_erasure_receipts")]:
        for tenant, lead, ref, mobile in db.execute("SELECT tenant_id,lead_id,case_ref,mobile_e164 FROM " + table):
            row = cases.get((tenant, lead))
            if not row or row[2:4] != (ref, mobile):
                raise ValueError("Independent register is older or inconsistent")
    for row in cases.values():
        tenant, lead, ref, mobile, version, actor, opened, completed = row
        if not completed:
            raise ValueError("An unresolved case needs review")
        for db in [current, control]:
            if db.execute("SELECT storage_mode FROM tenants WHERE id=?", (tenant,)).fetchone() != ("shared",):
                raise ValueError("Dedicated or unavailable tenant needs its own restore")
        if control.execute("SELECT 1 FROM scripted_phone_pilots WHERE tenant_id=? AND lead_id=?", (tenant, lead)).fetchone():
            raise ValueError("Restored session requires review")
        control.execute("INSERT INTO customer_erasure_cases(" + CASE_FIELDS + ") VALUES(?,?,?,?,?,?,?,?) "
                        "ON CONFLICT(tenant_id,lead_id) DO UPDATE SET completed_at=excluded.completed_at", row)
        crm.execute("INSERT INTO customer_erasure_receipts(tenant_id,lead_id,mobile_e164,case_ref,actor,erased_at) "
                    "VALUES(?,?,?,?,?,?) ON CONFLICT(tenant_id,lead_id) DO NOTHING",
                    (tenant, lead, mobile, ref, actor, completed))
        if crm.execute("SELECT 1 FROM leads WHERE tenant_id=? AND (id=? OR mobile_e164=?)", (tenant, lead, mobile)).fetchone():
            raise ValueError("Erased profile still present")
    for db in (crm, control):
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("Invalid restore")
        db.commit()
    return len(cases)


def restore(control_path, crm_path, current_path, directory):
    directory = Path(directory).resolve()
    if not directory.is_dir() or directory.stat().st_mode & 0o077 or directory.is_relative_to(ROOT):
        raise ValueError("Private output directory required")
    paths = [Path(p).resolve() for p in (control_path, crm_path, current_path)]
    if len({(p.stat().st_dev, p.stat().st_ino) for p in paths}) != 3:
        raise ValueError("Three distinct inputs required")
    work = Path(tempfile.mkdtemp(dir=directory, prefix=".restore-"))
    try:
        with closing(sqlite3.connect(work / "control.sqlite")) as control, closing(sqlite3.connect(work / "crm.sqlite")) as crm:
            for path, db in zip(paths, (control, crm)):
                with closing(private_db(path)) as source:
                    source.backup(db)
                db.execute("PRAGMA foreign_keys=ON")
            with closing(private_db(current_path)) as current:
                current.execute("BEGIN")
                count = replay(control, crm, current)
        for p in work.iterdir():
            p.chmod(0o600)
        dest = directory / ("verified-" + work.name.removeprefix(".restore-"))
        work.rename(dest)
        return dest, count
    finally:
        if work.exists():
            shutil.rmtree(work)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("restored_control", "restored_shared_crm", "independent_current_control", "private_directory"):
        parser.add_argument(arg)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        output, count = restore(*vars(args).values())
        print("Verified isolated databases:", output, "| CRM erasures checked:", count)
    except (ValueError, OSError, sqlite3.Error):
        parser.exit(1, "Restore held. Check input permissions, independent register, tenant scope and retained history.\n")
