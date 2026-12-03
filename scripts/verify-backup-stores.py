"""Inspect private D1 export files in isolated SQLite databases on runner disk."""
import contextlib
import json
import pathlib
import re
import runpy
import sqlite3
import sys
import tempfile

verify = runpy.run_path(str(pathlib.Path(__file__).with_name("verify-current-restore.py")))


@contextlib.contextmanager
def restored(directory, path, kind):
    if path.is_symlink() or not path.is_file() or path.stat().st_mode & 0o077:
        raise ValueError("private export required")
    with tempfile.TemporaryDirectory(dir=directory) as temp:
        db = sqlite3.connect(pathlib.Path(temp, "store.sqlite"), isolation_level=None)
        try:
            db.set_authorizer(verify["authorize"])
            with path.open(encoding="utf-8") as stream:
                pending = []
                for line in stream:
                    if not pending and (not line.strip() or line.lstrip().startswith("--")):
                        continue
                    # A quoted semicolon, comment or trigger body can span lines.
                    for part in re.finditer(r"[^;]*;|[^;]+$", line, re.S):
                        token = part.group()
                        if not pending and not token.strip():
                            continue
                        pending.append(token)
                        if token.endswith(";"):
                            statement = "".join(pending)
                            if sqlite3.complete_statement(statement):
                                db.execute(statement)
                                pending.clear()
                if pending:
                    db.execute("".join(pending))
            if not verify["schema_status"](kind, db)["passed"]:
                raise ValueError("schema mismatch")
            yield db
        finally:
            db.close()


def check(action, directory):
    with restored(directory, directory / "control.sql", "control") as control:
        tenants = control.execute("SELECT id,dedicated_binding FROM tenants WHERE storage_mode='dedicated' ORDER BY dedicated_binding,id").fetchall()
        bindings = [binding for _, binding in tenants]
        if len(set(bindings)) != len(bindings) or any(not isinstance(b,str) or not re.fullmatch(r"DEDICATED_DB_[A-Z0-9_]{3,60}",b) for b in bindings):
            raise ValueError("ambiguous dedicated scope")
        if action == "inventory":
            return bindings
        if len(list(directory.glob("dedicated-*.sql"))) != len(tenants):
            raise ValueError("incomplete dedicated stores")
        stores = [(None, "crm.sql")] + [(tid, f"dedicated-{i}.sql") for i,(tid,_) in enumerate(tenants)]
        for tid, name in stores:
            with restored(directory, directory / name, "crm") as crm:
                if not verify["paired"](control, crm, tid)["passed"]:
                    raise ValueError("paired evidence mismatch")
        return {"verifiedStores": len(stores)+1, "dedicatedStores": len(tenants)}


if __name__ == "__main__":
    try:
        action, raw = sys.argv[1:]
        directory = pathlib.Path(raw).resolve()
        if action not in ("inventory","verify") or directory.stat().st_mode & 0o077:
            raise ValueError("invalid arguments")
        print(json.dumps(check(action, directory)))
    except Exception:
        sys.exit("Private export schema, ownership or paired evidence check failed")
