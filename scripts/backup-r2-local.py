"""Create a verified encrypted snapshot of the calling R2 bucket on private local storage."""
import argparse
import hashlib
import hmac
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import uuid

SOURCE = "callingr2:ar3d-calling-recordings"
ROOT = Path(__file__).resolve().parents[1]


class SnapshotFailure(RuntimeError):
    """A provider/tool failure with a safe, non-sensitive diagnostic code."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def run_stage(run, code, command, **kwargs):
    try:
        return run(command, **kwargs)
    except (OSError, subprocess.SubprocessError):
        raise SnapshotFailure(code) from None


def archive_tag(objects, key):
    """Authenticate membership and bytes even for an empty snapshot."""
    tag = hmac.new(key, b"AR3D R2 archive manifest v1", hashlib.sha256)
    if not objects.is_dir() or objects.is_symlink():
        raise ValueError("Snapshot objects missing")
    for path in sorted(objects.rglob("*")):
        if path.is_symlink():
            raise ValueError("Unexpected snapshot link")
        if path.is_file():
            name = path.relative_to(objects).as_posix().encode()
            tag.update(len(name).to_bytes(8, "big"))
            tag.update(name)
            with path.open("rb") as stream:
                digest = hashlib.sha256()
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    digest.update(chunk)
                tag.update(digest.digest())
    return tag.hexdigest()


def snapshot(directory, key_file, restore_from=None, run=subprocess.run):
    directory, key_file = Path(directory).resolve(), Path(key_file).resolve()
    if not directory.is_dir() or not key_file.is_file():
        raise ValueError("Private backup directory and key file required")
    for path in (directory, key_file):
        if path.is_relative_to(ROOT) or path.stat().st_mode & 0o077:
            raise ValueError("Use private paths outside the repository")
    if restore_from:
        restore_from = Path(restore_from).resolve()
        if (not restore_from.is_dir() or restore_from.is_relative_to(ROOT)
                or restore_from.stat().st_mode & 0o077):
            raise ValueError("Private local snapshot required")
    key = key_file.read_bytes()
    if len(key) != 32:
        raise ValueError("A 32-byte backup key is required")
    if restore_from:
        expected = (restore_from / "archive.hmac").read_text().strip()
        if not hmac.compare_digest(expected, archive_tag(restore_from / "objects", key)):
            raise ValueError("Snapshot authentication failed")
    env = dict(os.environ)
    # rclone's crypt backend handles content and filename encryption. The source
    # account uses a bucket-scoped read-only token in the operator's rclone config.
    password = hmac.new(key, b"AR3D Calling R2 crypt v1", hashlib.sha256).hexdigest()
    secret = run_stage(run, "rclone_obscure_failed", ["rclone", "obscure", "-"],
                       input=password, text=True, capture_output=True, check=True).stdout.strip()
    dest = directory / (("restored-" if restore_from else "r2-") + uuid.uuid4().hex)
    with tempfile.TemporaryDirectory(dir=directory, prefix=".calling-r2-") as staging:
        bundle = Path(staging) / "bundle"
        bundle.mkdir(mode=0o700)
        objects = bundle / "objects"
        objects.mkdir(mode=0o700)
        env.update(RCLONE_CONFIG_CALLINGVAULT_TYPE="crypt",
                   RCLONE_CONFIG_CALLINGVAULT_REMOTE=str(restore_from / "objects" if restore_from else objects),
                   RCLONE_CONFIG_CALLINGVAULT_PASSWORD=secret,
                   RCLONE_CONFIG_CALLINGVAULT_FILENAME_ENCRYPTION="standard",
                   RCLONE_CONFIG_CALLINGVAULT_DIRECTORY_NAME_ENCRYPTION="true")
        source, target = ("callingvault:", str(objects)) if restore_from else (SOURCE, "callingvault:")
        stages = (
            ("rclone_restore_copy_failed", ["copy", "--metadata"]),
            ("rclone_restore_check_failed", ["check", "--download"]),
        ) if restore_from else (
            ("rclone_copy_failed", ["copy", "--metadata"]),
            ("rclone_check_failed", ["check", "--download"]),
        )
        for code, command in stages:
            run_stage(run, code, ["rclone", *command, source, target], env=env,
                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        if restore_from:
            objects.rename(dest)
        else:
            (bundle / "archive.hmac").write_text(archive_tag(objects, key))
            bundle.rename(dest)
    return dest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("private_directory")
    parser.add_argument("private_key_file")
    parser.add_argument("--restore-from", help="Decrypt an existing snapshot into a new private local directory")
    args = parser.parse_args()
    if not shutil.which("rclone"):
        parser.exit(1, "Install rclone and configure the bucket-read-only callingr2 remote.\n")
    try:
        print("Verified local result", snapshot(args.private_directory, args.private_key_file, args.restore_from))
    except SnapshotFailure as error:
        parser.exit(1, f"Snapshot failed (safe code: {error.code}). Check private storage and rclone access.\\n")
    except (OSError, ValueError, subprocess.SubprocessError):
        parser.exit(1, "Snapshot failed (safe code: snapshot_validation_failed). Check private storage and rclone access.\\n")
