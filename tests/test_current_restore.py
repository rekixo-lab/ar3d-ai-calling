import importlib.util
import pathlib
import sqlite3
import unittest

root = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("restore_current", root / "scripts/verify-current-restore.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

def fresh(kind):
    db = sqlite3.connect(":memory:")
    for p in sorted((root / "migrations" / kind).glob("*.sql")):
        db.executescript(p.read_text())
    return db

class CurrentRestoreTests(unittest.TestCase):
    def setUp(self):
        self.control, self.crm = fresh("control"), fresh("crm")
        self.addCleanup(self.control.close)
        self.addCleanup(self.crm.close)

    def test_current_schema_and_pair(self):
        c, r = self.control, self.crm
        # SQL exports may quote table identifiers. Current empty databases
        # contain seeded system identities only; no customer rows.
        result = m.verify_pair("\n".join(c.iterdump()), "\n".join(r.iterdump()))
        self.assertTrue(result["passed"], result)
        self.assertFalse(result["currentProductionRestored"])
        self.assertTrue(result["independentSuppressionReplayRequired"])
        c.execute("DROP TRIGGER trg_minute_ledger_no_update")
        result = m.verify_pair("\n".join(c.iterdump()), "\n".join(r.iterdump()))
        self.assertFalse(result["passed"])
        self.assertGreater(result["control"]["missingObjects"], 0)

    def test_unknown_crm_tenant_is_not_recoverable(self):
        self.crm.execute("""INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at)
          VALUES('unknown','synthetic-lead','Fictional','+919000000001','excel',
          '2026-11-30T00:00:00.000Z','2026-11-30T00:00:00.000Z')""")
        result = m.paired(self.control, self.crm)
        self.assertFalse(result["passed"])
        self.assertGreater(result["sharedScopeMismatches"], 0)

    def test_refuse_cross_database_access(self):
        with self.assertRaises(sqlite3.DatabaseError):
            m.load_dump("control", "ATTACH ':memory:' AS other;")
