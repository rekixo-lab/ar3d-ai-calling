import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]


class CustomerRestoreTest(unittest.TestCase):
    def test_encrypted_snapshot_predating_erasure(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sql_files = []
            for kind in ('control', 'crm'):
                with closing(sqlite3.connect(':memory:')) as db:
                    for migration in sorted((ROOT / 'migrations' / kind).glob('*.sql')):
                        # A snapshot predating erasure has no later dependent migrations.
                        cutoff = 40 if kind == 'control' else 32
                        if int(migration.name.split('_', 1)[0]) < cutoff:
                            db.executescript(migration.read_text())
                    for tenant in ('first', 'second'):
                        if kind == 'control':
                            db.execute("INSERT INTO tenants(id,slug,display_name,plan_code,storage_mode,status,created_at,updated_at) VALUES(?,?,?,'starter','shared','active','v1','v1')", (tenant,) * 3)
                        else:
                            db.execute("INSERT INTO leads(tenant_id,id,mobile_e164,source_type,created_at,updated_at) VALUES(?,'lead','+919000000001','excel','v1','v1')", (tenant,))
                    db.commit()
                    path = root / (kind + '.sql')
                    path.write_text('\n'.join(db.iterdump()))
                    path.chmod(0o600)
                    sql_files.append(path)
            key = root / 'key'
            key.write_bytes(os.urandom(32))
            key.chmod(0o600)
            archive = root / 'snapshot'
            command = ['node', ROOT / 'scripts/backup-archive.mjs']
            subprocess.run(command + ['seal', *sql_files, key, archive], check=True, capture_output=True)
            subprocess.run(command + ['verify-restore', archive, key], check=True, capture_output=True)
            extracted = root / 'extract'
            subprocess.run(command + ['extract', archive, key, extracted], check=True, capture_output=True)
            inputs = []
            for source in sorted(extracted.glob('*.sql')):
                path = source.with_suffix('.sqlite')
                with closing(sqlite3.connect(path)) as db:
                    db.executescript(source.read_text())
                path.chmod(0o600)
                inputs.append(path)
            current = root / 'current.sqlite'
            with closing(sqlite3.connect(current)) as db:
                with closing(sqlite3.connect(inputs[0])) as old:
                    old.backup(db)
                db.executescript((ROOT / 'migrations/control/0040_customer_erasure.sql').read_text())
                db.execute("INSERT INTO customer_erasure_cases VALUES('first','lead','case','+919000000001','v1','admin','t1',NULL)")
                db.commit()
            current.chmod(0o600)
            command = ['python3', ROOT / 'scripts/replay-restored-erasures.py', *inputs, current, root]
            self.assertNotEqual(subprocess.run(command, capture_output=True).returncode, 0)
            self.assertFalse(list(root.glob('verified-*')))
            with closing(sqlite3.connect(current)) as db:
                db.execute("UPDATE customer_erasure_cases SET completed_at='t2'")
                db.commit()
            subprocess.run(command, check=True, capture_output=True)
            result, = root.glob('verified-*')
            with closing(sqlite3.connect(result / 'crm.sqlite')) as db:
                self.assertEqual(db.execute('SELECT tenant_id FROM leads').fetchall(), [('second',)])
                with self.assertRaisesRegex(sqlite3.IntegrityError, 'suppressed'):
                    db.execute("INSERT INTO leads(tenant_id,id,mobile_e164,source_type,created_at,updated_at) VALUES('first','new','+919000000001','excel','v2','v2')")
            with closing(sqlite3.connect(inputs[1])) as original:
                self.assertEqual(original.execute('SELECT COUNT(*) FROM leads').fetchone(), (2,))
