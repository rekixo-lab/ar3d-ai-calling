# Production activation: one checklist, one deployment

Use only the **production** GitHub environment and **main** branch. Never paste real credentials into a commit, issue, chat, or workflow logs.

1. Run **AR3D AI Calling - production readiness and recovery acceptance** from Actions. Keep backup_and_restore off for the initial check. Open the job summary: it lists the exact GitHub secret/variable names and which formats or remote checks failed. A failed check is deliberate; the report does not authorize provider use.
2. Obtain independently approved provider contracts, real credentials and successful acceptance from the corresponding providers. Set the listed secrets in Settings > Environments > production. Review the existing authority, backup, and provider-specific setup documentation. Do not set readiness/approval flags solely to make a report green.
3. Run **AR3D AI Calling - guarded main auto deployment**, operation deploy, confirmation AR3D_MAIN_ONLY. Select the appropriate private authority group and acknowledge the actual reviewed authority credentials. This runs the required tests, selected private deploys, guarded migrations, main deploy and smoke verification.
4. Run the readiness workflow again with backup_and_restore selected when the dedicated backup vault and its scoped access keys are configured. It creates an encrypted backup, then runs the isolated restore drill only on backup success. This does not overwrite live databases.

Provider-native approvals, live call acceptance, billing/settlement checks, human handoff completion and an independent commercial/security review cannot be established by a configuration check. Existing feature switches are not changed. No dummy approval or credential is valid.

## GitHub main branch protection (manual administrator step)

Before the next production deployment, open **Settings → Branches → Add branch protection rule** for `main`. Require pull requests, require the `foundation-tests` and `browser-e2e` status checks and require the branch to be up to date, enforce the rule for administrators, require linear history, and block force pushes and deletions. Require one approval if a second reviewer is available. The deployment now checks GitHub's read-only `protected` flag and stops before migrations when `main` is unprotected. That flag confirms some protection exists; it does not prove each setting above, so verify the rule itself in Settings.
