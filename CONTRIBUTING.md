# Working on SmartFlo

Start from the latest `main` and use one branch per change. Keep each pull request focused enough to review in one sitting.

## Before opening a pull request

- Read the staged diff with `git diff --cached`. Keep environment files, database backups, real receipts, customer details and deployment settings off GitHub.
- Write a commit subject that describes the change. For example, `Keep delivered COD parcels pending until the courier pays` explains the behavior a reviewer should check.
- If a change affects stock, payments or returns, include a test for the business rule. Use isolated test data.
- Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Check phone-sized layouts if the UI changed.

Explain the problem and how to reproduce the fix in the pull request. Once checks pass and review is complete, squash related work into a single commit with a descriptive title. Keep unrelated changes in separate pull requests.
