"""Run the encrypted D1 and R2 backup commands on an authorized local host.
A private scheduler can invoke this script. It never restores production.
"""
import argparse
import fcntl
import os
import pathlib
import stat
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]

def backup(directory, key):
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):
        raise ValueError("Local authorized operator host required")
    directory, key = pathlib.Path(directory).resolve(), pathlib.Path(key).resolve()
    if not directory.is_dir() or not key.is_file() or key.stat().st_size != 32:
        raise ValueError("Private directory and 32-byte backup key required")
    for path in (directory, key):
        if path.is_relative_to(ROOT) or stat.S_IMODE(path.stat().st_mode) & 0o077:
            raise ValueError("Use private paths outside repository")
    os.umask(0o077)
    fd = os.open(directory / ".calling-backup.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode) or os.fstat(fd).st_mode & 0o077:
            raise ValueError("Invalid backup lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        results = []
        for cmd, seconds in [
            (["node", str(ROOT / "scripts/backup-export-local.mjs"), "EXPORT_TWO_VERIFIED_CALLING_DATABASES", str(directory), str(key)], 900),
            ([sys.executable, str(ROOT / "scripts/backup-r2-local.py"), str(directory), str(key)], 14400),
        ]:
            try:
                subprocess.run(cmd, cwd=ROOT, timeout=seconds, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                results.append(True)
            except (OSError, subprocess.SubprocessError):
                results.append(False)
        print("D1 paired verification:", "PASS" if results[0] else "FAIL")
        print("R2 encrypted backup:", "PASS" if results[1] else "FAIL")
        return all(results)
    finally:
        os.close(fd)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("confirmation", choices=["BACKUP_AUTHORIZED_CALLING_PRODUCTION"])
    parser.add_argument("directory")
    parser.add_argument("key")
    args = parser.parse_args()
    try:
        sys.exit(0 if backup(args.directory, args.key) else 1)
    except (OSError, ValueError):
        parser.exit(1, "Backup runner refused: verify private paths, lock and authorization.\n")
