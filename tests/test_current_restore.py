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
        self.assertEqual(result["paired"]["handoffScopeMismatches"], 0)
        self.assertEqual(result["paired"]["handoffFundingMismatches"], 0)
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

class HandoffRestorePairTests(unittest.TestCase):
    def setUp(self):
        # Minimal synthetic projections of the real tables isolate paired
        # evidence checks; the full migration schema is covered above.
        self.c, self.r = sqlite3.connect(":memory:"), sqlite3.connect(":memory:")
        self.addCleanup(self.c.close)
        self.addCleanup(self.r.close)
        self.c.executescript("""
          CREATE TABLE ai_handoff_routes(tenant_id,revision,state,created_at,expires_at,staff_number);
          CREATE TABLE scripted_phone_pilots(id,tenant_id,job_id,provider_call_id,provider_account_id,caller,destination,lead_id);
          CREATE TABLE tenant_minute_holds(tenant_id,job_id,state,reserved_seconds,charged_seconds,evidence_ref);
          CREATE TABLE provider_cost_reservations(tenant_id,job_id,reserved_seconds);
          INSERT INTO ai_handoff_routes VALUES('tenant',2,'approved',10,1000,'staff');
          INSERT INTO scripted_phone_pilots VALUES('session','tenant','job','primary','account','caller','customer','lead');
          INSERT INTO tenant_minute_holds VALUES('tenant','attempt','settled',60,30,'plivo-cdr:child');
          INSERT INTO provider_cost_reservations VALUES('tenant','attempt',60);
        """)
        self.r.executescript("""
          CREATE TABLE ai_behavior_call_jobs(tenant_id,id,session_id,provider_account_id,caller,destination,lead_id,call_uuid);
          CREATE TABLE ai_handoff_attempts(tenant_id,job_id,id,session_id,route_revision,primary_uuid,staff_uuid,state,created_at,deadline,reserved_seconds,billed_seconds);
          INSERT INTO ai_behavior_call_jobs VALUES('tenant','job','session','account','caller','customer','lead','primary');
          INSERT INTO ai_handoff_attempts VALUES('tenant','job','attempt','session',2,'primary','child','settled',20,900,60,30);
        """)

    def check(self, scope=0, funding=0):
        self.assertEqual(m.handoff_pair_mismatches(self.c, self.r), (scope, funding))

    def test_historical_scope_and_reverse_hold(self):
        self.check()
        self.c.execute("DELETE FROM tenant_minute_holds")
        self.check(funding=1)
        self.c.execute("DELETE FROM provider_cost_reservations")
        self.check(funding=1)
        self.r.execute("UPDATE ai_handoff_attempts SET state='released'")
        self.check()
        self.c.execute("UPDATE ai_handoff_routes SET revision=3")
        self.check(scope=1)

    def test_valid_inflight_receipt_and_mismatched_settlement(self):
        self.r.execute("UPDATE ai_handoff_attempts SET state='receipt'")
        self.c.execute("UPDATE tenant_minute_holds SET state='held',charged_seconds=NULL,evidence_ref=NULL")
        self.check()
        self.r.execute("UPDATE ai_handoff_attempts SET state='settled'")
        self.check(funding=1)
        self.c.execute("UPDATE tenant_minute_holds SET state='settled',charged_seconds=30,evidence_ref='plivo-cdr:other'")
        self.check(funding=1)
        self.c.execute("UPDATE tenant_minute_holds SET evidence_ref='plivo-cdr:child'")
        self.check()
        self.c.execute("UPDATE provider_cost_reservations SET reserved_seconds=90")
        self.check(funding=1)

    def test_wrong_scope_and_route_expiry(self):
        self.c.execute("UPDATE scripted_phone_pilots SET provider_call_id='other-primary'")
        self.check(scope=1)
        self.c.execute("UPDATE scripted_phone_pilots SET provider_call_id='primary'")
        self.c.execute("UPDATE ai_handoff_routes SET expires_at=899")
        self.check(scope=1)
        self.c.execute("UPDATE ai_handoff_routes SET expires_at=1000,staff_number='customer'")
        self.check(scope=1)

    def test_interrupted_no_submission_release(self):
        self.r.execute("UPDATE ai_handoff_attempts SET state='unused',staff_uuid=NULL,billed_seconds=NULL")
        self.c.execute("UPDATE tenant_minute_holds SET state='released',charged_seconds=0,evidence_ref='handoff-no-submission:attempt'")
        self.check()
        self.r.execute("UPDATE ai_handoff_attempts SET state='released'")
        self.check()
        self.c.execute("UPDATE tenant_minute_holds SET evidence_ref='incorrect'")
        self.check(funding=1)
