import importlib.util
from pathlib import Path
import sqlite3
import unittest

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("restored", root / "scripts/verify-restored-tenant.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RestoreAcceptance(unittest.TestCase):
    def test_detects_cross_store_drift_and_restored_opt_out(self):
        control, crm = sqlite3.connect(":memory:"), sqlite3.connect(":memory:")
        self.addCleanup(control.close)
        self.addCleanup(crm.close)
        control.executescript("""CREATE TABLE tenants(id, storage_mode);
          INSERT INTO tenants VALUES('t','shared');
          CREATE TABLE tenant_minute_holds(tenant_id,job_id,charged_seconds,evidence_ref,state);
          INSERT INTO tenant_minute_holds VALUES('t','j',60,'plivo-cdr:c','settled');""")
        crm.executescript("""CREATE TABLE verified_provider_call_costs(tenant_id,job_id,provider_call_uuid,billed_seconds);
          CREATE TABLE verified_industry_call_costs(tenant_id,job_id,provider_call_uuid,billed_seconds);
          CREATE TABLE industry_notice_jobs(tenant_id,id,call_uuid,billed_seconds,state);
          CREATE TABLE leads(tenant_id,mobile_e164,consent_status,dnd_status);
          INSERT INTO leads VALUES('t','+919000000001','unknown','unknown');""")
        def check():
            return module.inspect(control, crm, 't', ['+919000000001'])
        self.assertEqual(check()['reactivatedContacts'], 1)
        self.assertEqual(check()['mismatchedReceipts'], 1)
        crm.execute("INSERT INTO verified_provider_call_costs VALUES('t','j','c',60)")
        crm.execute("UPDATE leads SET consent_status='denied',dnd_status='blocked'")
        self.assertTrue(check()['passed'])
