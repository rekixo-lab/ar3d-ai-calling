import pathlib
import sqlite3
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class StoreRecoveryTests(unittest.TestCase):
    def test_large_export_and_dedicated_membership(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = pathlib.Path(tmp)
            bundle = work / "bundle"
            bundle.mkdir(mode=0o700)
            for kind in ("control","crm"):
                db = sqlite3.connect(":memory:")
                for path in sorted((ROOT / "migrations" / kind).glob("*.sql")):
                    db.executescript(path.read_text())
                if kind == "control":
                    db.execute("""INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,dedicated_binding,status,created_at,updated_at)
                    VALUES('dedicated','example','Example','enterprise','dedicated','DEDICATED_DB_EXAMPLE','active','2026-12-03','2026-12-03')""")
                sql = "\n".join(db.iterdump())
                db.close()
                target = work / (kind + ".sql")
                target.write_text(sql)
                target.chmod(0o600)
            extra = work / "dedicated-0.sql"
            extra.write_text((work / "crm.sql").read_text())
            extra.chmod(0o600)
            with extra.open("a") as stream:
                line = "\n--" + ("x" * 16384) + "\n"
                for _ in range(4096):
                    stream.write(line)
            code = """
              import assert from 'node:assert/strict';
              import {sealStores,verifyStores} from './scripts/backup-stores.mjs';
              const [work,bundle]=process.argv.slice(1),key=Buffer.alloc(32,6);
              const sealed=await sealStores(work,bundle,key,{exporter:async(dir,bindings)=>assert.deepEqual(bindings,['DEDICATED_DB_EXAMPLE'])});
              assert.deepEqual(await verifyStores(bundle,key,sealed.files),{verifiedStores:3,dedicatedStores:1});
              await assert.rejects(verifyStores(bundle,key,sealed.files.slice(0,2)));
              sealed.files[2].tag='0'.repeat(32);
              await assert.rejects(verifyStores(bundle,key,sealed.files));
            """
            subprocess.run(["node","--input-type=module","-e",code,str(work),str(bundle)],cwd=ROOT,check=True)
            with extra.open("a") as stream:
                stream.write("INSERT INTO leads(tenant_id,id,name,mobile_e164,source_type,created_at,updated_at) VALUES('someone-else','lead','Test','+919000000001','excel','now','now');")
            result = subprocess.run(["python3","scripts/verify-backup-stores.py","verify",str(work)],cwd=ROOT,capture_output=True)
            self.assertNotEqual(result.returncode,0)
