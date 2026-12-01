import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class MainOnlyDeploymentLayoutTests(unittest.TestCase):
    def test_only_approved_production_cloudflare_workflows_exist(self):
        workflows = {p.name: p for p in (ROOT / ".github/workflows").glob("deploy-*.yml")}
        self.assertEqual(set(workflows), {"deploy-production.yml", "deploy-private-authorities.yml"})
        source = workflows["deploy-production.yml"].read_text()
        self.assertIn("workflow_dispatch:", source)
        self.assertIn("  push:\n    branches: [main]", source)
        self.assertIn("steps.schema.outputs.schema_state == 'fresh'", source)
        self.assertIn("node scripts/main-cloudflare.mjs ready", source)
        self.assertIn("node scripts/smoke-main.mjs", source)
        self.assertIn("environment: production", source)
        self.assertIn("AR3D_MAIN_CONTROL_DB_ID", source)
        self.assertIn("AR3D_MAIN_CRM_DB_ID", source)
        for operation in ("preflight", "initialize", "deploy"):
            self.assertIn(" - " + operation, source)

    def test_private_authorities_are_production_main_only_and_not_public(self):
        source = (ROOT / ".github/workflows/deploy-private-authorities.yml").read_text()
        for required in (
            "workflow_dispatch:",
            "github.ref == 'refs/heads/main'",
            "environment: production",
            "authority_reviewed",
            'test "$AUTHORITY_REVIEWED" = true',
            "prepare-private-worker-deploy.mjs",
            '--config "deploy/private-$kind.jsonc"',
            "--secrets-file",
        ):
            self.assertIn(required, source)
        for forbidden in ("pull_request:", "  push:", "  schedule:", "d1 execute", "--temporary", "deploy-staging"):
            self.assertNotIn(forbidden, source)
        kinds = ("consent", "dnd", "notice-record", "notice-identity", "gst-irp")
        self.assertEqual(
            {p.name for p in (ROOT / "deploy").glob("private-*.jsonc")},
            {"private-" + kind + ".jsonc" for kind in kinds},
        )
        for kind in kinds:
            config = json.loads((ROOT / "deploy" / ("private-" + kind + ".jsonc")).read_text())
            self.assertEqual(config["name"], "ar3d-calling-" + kind)
            self.assertEqual(config["main"], "../src/private-" + kind + "-worker.mjs")
            self.assertFalse(config["workers_dev"])
            self.assertFalse(config["preview_urls"])
            self.assertEqual(config["routes"], [])
            self.assertFalse(config["observability"]["enabled"])
            for forbidden in ("d1_databases", "r2_buckets", "services", "queues", "triggers", "assets"):
                self.assertNotIn(forbidden, config)

    def test_main_scripts_and_production_only(self):
        scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
        self.assertIn("smoke:main", scripts)
        self.assertIn("test", scripts)
        self.assertTrue((ROOT / "scripts/smoke-main.mjs").is_file())
        self.assertTrue((ROOT / "scripts/main-cloudflare.mjs").is_file())
        self.assertTrue((ROOT / "wrangler.example.jsonc").is_file())
        for path in [
            ".github/workflows/deploy-staging.yml",
            "docs/STAGING.md",
            "scripts/check-staging.mjs",
            "scripts/smoke-staging.mjs",
            "wrangler.staging.example.jsonc",
        ]:
            self.assertFalse((ROOT / path).exists(), path)

    def test_main_config_is_isolated(self):
        config = json.loads((ROOT / "wrangler.example.jsonc").read_text())
        self.assertEqual(config["name"], "ar3d-ai-calling")
        self.assertEqual(config["triggers"], {"crons": ["* * * * *"]})
        self.assertEqual(config["routes"], [
            {"pattern": "aicalling.ar3dstudio.in", "custom_domain": True}
        ])
        self.assertEqual(
            {item["database_name"] for item in config["d1_databases"]},
            {"ar3d-calling-control", "ar3d-calling-shared-crm"},
        )
        self.assertEqual(config["r2_buckets"][0]["bucket_name"], "ar3d-calling-recordings")


if __name__ == "__main__":
    unittest.main()
