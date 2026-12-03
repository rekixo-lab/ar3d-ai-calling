import importlib.util
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "backup-r2-local.py"
SPEC = importlib.util.spec_from_file_location("backup_r2_local", MODULE_PATH)
BACKUP = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BACKUP)


class BackupR2DiagnosticsTests(unittest.TestCase):
    def fixture(self, root):
        private = Path(root)
        work = private / "work"
        work.mkdir(mode=0o700)
        key = private / "key.bin"
        key.write_bytes(bytes(range(32)))
        key.chmod(0o600)
        return work, key

    def successful_runner(self, command, **kwargs):
        if command[1] == "obscure":
            return SimpleNamespace(stdout="synthetic-obscured-value\n")
        if command[1] == "copy":
            target = Path(kwargs["env"]["RCLONE_CONFIG_CALLINGVAULT_REMOTE"])
            target.mkdir(mode=0o700, exist_ok=True)
            (target / "synthetic-encrypted-object").write_bytes(b"encrypted synthetic bytes")
        return SimpleNamespace(stdout="")

    def test_backup_snapshot_is_authenticated_and_reports_no_secrets(self):
        with TemporaryDirectory(prefix="ar3d-r2-test-") as root:
            work, key = self.fixture(root)
            result = BACKUP.snapshot(work, key, run=self.successful_runner)
            self.assertTrue((result / "archive.hmac").is_file())
            self.assertTrue((result / "objects" / "synthetic-encrypted-object").is_file())
            expected = BACKUP.archive_tag(result / "objects", key.read_bytes())
            self.assertEqual((result / "archive.hmac").read_text(), expected)

    def test_copy_and_check_failures_have_only_safe_stage_codes(self):
        with TemporaryDirectory(prefix="ar3d-r2-test-") as root:
            work, key = self.fixture(root)

            def fail_copy(command, **kwargs):
                if command[1] == "obscure":
                    return SimpleNamespace(stdout="synthetic-obscured-value\n")
                if command[1] == "copy":
                    raise subprocess.CalledProcessError(1, command, stderr="private path and credentials")
                return SimpleNamespace(stdout="")

            with self.assertRaises(BACKUP.SnapshotFailure) as caught:
                BACKUP.snapshot(work, key, run=fail_copy)
            self.assertEqual(caught.exception.code, "rclone_copy_failed")
            self.assertNotIn("private path", str(caught.exception))
            self.assertNotIn("credentials", str(caught.exception))

        with TemporaryDirectory(prefix="ar3d-r2-test-") as root:
            work, key = self.fixture(root)

            def fail_check(command, **kwargs):
                if command[1] == "obscure":
                    return SimpleNamespace(stdout="synthetic-obscured-value\n")
                if command[1] == "copy":
                    target = Path(kwargs["env"]["RCLONE_CONFIG_CALLINGVAULT_REMOTE"])
                    target.mkdir(mode=0o700, exist_ok=True)
                    (target / "synthetic-encrypted-object").write_bytes(b"encrypted synthetic bytes")
                    return SimpleNamespace(stdout="")
                raise subprocess.CalledProcessError(1, command, stderr="private provider response")

            with self.assertRaises(BACKUP.SnapshotFailure) as caught:
                BACKUP.snapshot(work, key, run=fail_check)
            self.assertEqual(caught.exception.code, "rclone_check_failed")
            self.assertNotIn("private provider response", str(caught.exception))

    def test_restore_copy_and_check_failures_are_distinguished(self):
        with TemporaryDirectory(prefix="ar3d-r2-test-") as root:
            work, key = self.fixture(root)
            restore = Path(root) / "restore"
            restore.mkdir(mode=0o700)
            objects = restore / "objects"
            objects.mkdir(mode=0o700)
            (objects / "synthetic-encrypted-object").write_bytes(b"encrypted synthetic bytes")
            (restore / "archive.hmac").write_text(BACKUP.archive_tag(objects, key.read_bytes()))
            def fail_restore(command, **kwargs):
                if command[1] == "obscure":
                    return SimpleNamespace(stdout="synthetic-obscured-value\n")
                raise subprocess.CalledProcessError(1, command, stderr="private restore details")
            with self.assertRaises(BACKUP.SnapshotFailure) as caught:
                BACKUP.snapshot(work, key, restore_from=restore, run=fail_restore)
            self.assertEqual(caught.exception.code, "rclone_restore_copy_failed")
            self.assertNotIn("private restore details", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
