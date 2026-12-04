import pathlib
import sqlite3
import unittest


class ProductionPhoneChecks(unittest.TestCase):
    def test_preserves_history_with_d1_pattern_limit(self):
        for store, migration in [('control', '0060'), ('crm', '0038')]:
            with self.subTest(store=store), sqlite3.connect(':memory:') as db:
                directory = pathlib.Path(__file__).resolve().parents[1] / 'migrations' / store
                for path in sorted(directory.glob('*.sql')):
                    if path.name.startswith(migration):
                        break
                    db.executescript(path.read_text())
                if store == 'control':
                    insert = ("INSERT INTO global_call_suppressions(mobile_e164,source,actor,created_at) "
                              "VALUES(?,'customer_request','test','now')")
                    db.execute(insert, ('+919000000000',))
                    table = 'global_call_suppressions'
                else:
                    db.execute("INSERT INTO leads(tenant_id,id,mobile_e164,source_type,created_at,updated_at) "
                               "VALUES('tenant','lead','+919000000000','other','now','now')")
                    insert = ("INSERT INTO lead_consent_claims(tenant_id,id,lead_id,destination,declared_status,"
                              "submitted_by,submitted_at) VALUES('tenant',hex(randomblob(16)),'lead',?,'yes','test','now')")
                    db.execute(insert, ('+919000000000',))
                    table = 'lead_consent_claims'
                before = db.execute(f'SELECT * FROM {table}').fetchall()
                db.setlimit(sqlite3.SQLITE_LIMIT_LIKE_PATTERN_LENGTH, 50)
                with self.assertRaisesRegex(sqlite3.OperationalError, 'pattern too complex'):
                    db.execute(insert, ('+919000000001',))
                db.executescript(path.read_text())
                self.assertEqual(db.execute(f'SELECT * FROM {table}').fetchall(), before)
                db.execute(insert, ('+919000000001',))
                for invalid in ['+915000000001', '+91900000000A', '+9190000000010', '+919000000001\x00']:
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute(insert, (invalid,))
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute(f'DELETE FROM {table}')
                self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
