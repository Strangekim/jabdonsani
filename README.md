# Signal · DAW Lab

Production lives at https://jobdongsani.co.kr/ . The OCI compose service names and database volume are unchanged. Production serves frontend/studio and backend/index.ts. Historical Next pages and game code are retained only for recovery.

- Run the static site with node frontend/studio/server.mjs and node --test frontend/studio/test.mjs. Audio and screenshot comparisons run entirely in the browser.
- The API uses the existing admins table and session login. Private runs, reviews and machine reports use daw_runs, daw_nodes and daw_keys, initialized on first use. The deployment page reads the public GitHub Actions history of this dashboard.
- A trusted checkout with a committed Cargo.lock can submit cargo test --workspace --locked via the downloadable worker.mjs. Use Node 22+, Git and Cargo. Set DAW_LAB_KEY in a secret store and DAW_MACHINE to an alias. Start with --preview. Optional first argument is a flat JSON object of numeric metrics. Review logs for sensitive data before enabling upload. Use only for trusted commits. Revoke keys on the machines page.
- No remote shell, automatic merging or automatic private repository access. Review decisions are local to this service. Logs are stored in PostgreSQL until removed by an operator.
- Rollback by deploying the prior snapshot ecece3f1d9b4f31b8870f5412b0a2a8b65e99326 via a revert commit. Do not delete pgdata or the uploads directory.
