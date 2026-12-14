# Frontend branches and Vercel

- Feature branches (`fix/…`, `feat/…`) open PRs into `develop`. GitHub Actions runs lint, unit tests and the Angular build with the checked-in Bun lockfile. These checks do not deploy or need Vercel secrets.
- `develop` is the only automatic Vercel Preview branch. Batch reviewed changes before merging if build volume is high. A branch-scoped Preview is not an isolated backend: inspect the preview environment and use test accounts before testing write, push, or analytics flows.
- `main` stays the production branch and GitHub default branch. Release via a reviewed `develop` → `main` PR. Prefer a merge commit for that release PR to keep the shared branch ancestry; keep direct pushes off `main`. If a production hotfix goes directly through a PR to `main`, merge it back into `develop` before the next release.

## Rollout (requires a separate release decision)

1. Review the setup PR, confirm `main` remains the Vercel production branch, and merge the policy into `main` when a production build is acceptable. The merge can trigger a normal production build. The policy does not clear a rate limit already in force.
2. Create `develop` from the updated `main`, not from an old feature branch. Creation may queue the first Preview; check Preview-scoped environment variables and the Auth0 callback/origin configuration before testing it.
3. Verify a feature push carrying the new config does not auto-build on Vercel, that Actions runs on a PR to `develop`, and that a `develop` push gets a Preview. Branches cut before the config change should incorporate current `develop` before relying on the rule. Do not retarget existing PRs implicitly.
4. If supported by the repository plan, require the GitHub check named **Lint, test and build** for PRs into both branches once it has run successfully. Do not require per-feature Vercel preview status; those builds are intentionally skipped.

The branch allowlist controls Git-triggered deployments; it does not block manual deployments or other deploy integrations. The setup makes no Auth0, production domain, backend, or Vercel dashboard changes. If the policy needs reverting, use a reviewed revert PR rather than changing the production branch.

References: [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration) and [Bun lockfile installs](https://bun.com/docs/pm/cli/install).
