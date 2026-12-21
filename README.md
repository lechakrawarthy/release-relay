# Release Relay

I built Release Relay for small software teams that need to see which checks have passed, what blocks approval, and how to roll back if a release goes wrong.

[Visit the live demo](https://release-relay-demo.vercel.app/) or [open the checkout board directly](https://release-relay-demo.vercel.app/#demo-checkout). Changes stay in your browser tab, and **Reset demo** restores the sample data. The local setup below runs the full Express and MongoDB app.

![25-second walkthrough of a blocked checkout, a no-go decision, new evidence, approval, and rollback](docs/release-relay-workflow.gif)

## What it does

- Create a release with a service, version, owner, required and optional checks, and a rollback plan.
- Filter checks by status. Readiness always counts every required check, including hidden ones.
- Delete a newly created release after confirmation. Recording a check or decision permanently closes this option to protect the history.
- Record check results with an actor and evidence. Passed and blocked results both require evidence.
- Record a no-go decision and resolve checks afterward. The API rejects approval if any required check is pending or blocked.
- Record an actual rollback after approval. The latest 100 events show who recorded each change, when it happened, and what they entered.

## Run locally

Use Node.js 22.18 or newer, npm, and MongoDB. The included Compose file starts MongoDB 8 and persists data in a Docker volume. You can also use an existing MongoDB instance by setting `MONGODB_URI` in a local `.env` file. See `.env.example` for the defaults. Include the database name in the URI.

```sh
npm ci
docker compose up -d
npm run seed
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). If MongoDB is still starting, wait for it to accept connections and run the seed again. The seed inserts three sample releases and preserves any that already exist.

To run the production build locally, stop the development servers, then run `npm run build` and `npm start`. Express serves the API and built React app at [http://127.0.0.1:3001](http://127.0.0.1:3001) by default.

## Two-minute demo

1. Open **Checkout reliability update**. Two of three required checks have passed. The **Payment smoke test** is blocked because a retry produced a duplicate authorization.
2. Use **Put on hold** and enter a reason. Open the blocked check, select **Passed**, then add evidence such as “Staging retry returned one authorization.”
3. Select **Approve release**. Open **Activity** to see the original failure, the no-go decision, the rerun and the approval.
4. Use **Record rollback** to enter the result of a simulated rollback. Reload the page to verify the decision was saved.

<details>
<summary>Static screenshots</summary>

![Checkout release with a blocked payment smoke test](docs/release-board.png)

![Activity log after the failed check was resolved and the release was approved](docs/decision-history.png)

</details>

## Architecture and implementation

| Layer | Responsibility |
| --- | --- |
| React and Vite (`src/`) | Release navigation, readiness summary, forms, and the activity log. All persistent state comes from the API. |
| Express on Node.js (`server/app.ts`) | JSON routes, request validation with Zod, and HTTP error responses. |
| Release workflow (`server/domain.ts`) | Check rules, approval and rollback transitions, and history entries. |
| MongoDB (`server/db.ts`) | Stores each release, its checks and history in one document. |
| TypeScript (`shared/`) | Data types and status labels shared by the client and server. |

Each mutation sends the revision the user viewed. The API reads that revision, validates the requested change, and uses a MongoDB write filter with both the release ID and revision. A newer write causes the previous revision to miss the filter and returns HTTP 409. That prevents a stale approval from racing past a newly blocked check. Saving the decision and its history entry in the same MongoDB document makes the write atomic on a standalone instance.

| Method and path | Operation |
| --- | --- |
| `GET /api/releases?page=1` | List up to 25 releases, ordered by most recent change. |
| `POST /api/releases` | Create a release. |
| `GET /api/releases/:id` | Read a release and its activity. |
| `PATCH /api/releases/:id/checks/:checkId` | Update a check and its evidence. |
| `DELETE /api/releases/:id` | Send `{ "revision": 0 }` for an untouched release. Returns 204 on success, 400 for invalid input, 404 for a missing release or 409 if it changed. |
| `POST /api/releases/:id/decisions` | Record a go, no-go, or rollback decision. |

## Tests

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The seven API integration tests use a disposable MongoDB process to check validation, decision transitions, stale writes, and deletion. The Chromium test covers the checkout demo, check filtering, activity after reload, mobile layout, and the delete workflow in two browser sessions. The first test run downloads a MongoDB binary if it is missing.

The Vercel sandbox uses the same release rules with sample data stored in browser session storage. Run `npm run build:demo` and `npm run test:demo` to verify reload, isolation between tabs, and reset.

## Known limitations

- This assessment app assumes a trusted local workspace. Actor names are manually entered. Authentication and role-based permissions would be needed for verified approvals in a shared deployment.
- Evidence is provided by people. Release Relay does not query CI or run deployments or rollbacks.
- An approved release locks its checks. A subsequent attempt after rollback is tracked as a new release.
- The activity log retains the latest 100 entries and is intended for review within the app.

## Code0 usage

I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with Codex CLI. I selected the CLI through **Locate a CLI** when automatic detection failed. The table pairs each use with verification in the source or the test suite.

| Activity | How Code0 helped | Verification and outcome |
| --- | --- | --- |
| 1. Map the release data | Traced checks, activity, rollback details, and revisions from the MongoDB document to the Express routes. | The API tests confirm that the list returns summaries and the detail response includes saved checks and activity. |
| 2. Review validation and concurrent updates | Pointed out where Zod requires evidence and where the MongoDB write matches the release ID and revision. | Giving a check a passing status with blank evidence returns 400. A stale approval returns 409. The race test confirms that only one competing update is saved. |
| 3. Trace a check edit | Followed the check form through the PATCH request to the write that saves the result and its activity entry. It suggested a filtering regression test. | In Chromium, resolving the payment smoke test removes it from the **Blocked** view. The new evidence is still visible in **Activity** after reload. |
| 4. Add filtering and limited deletion | Helped implement a display-only filter and a MongoDB delete guarded by the initial revision. | Filtering leaves the approval count intact. The browser tests cover cancellation and confirmed deletion. The API test records a no-go just before deletion and confirms that the decision survives. |
| 5. Fix TypeScript build errors | Suggested declaring the HTTP status field explicitly and typing the mocked query with the MongoDB driver's `Filter<Release>` type. | The TypeScript and Vite build passes with strict and erasable syntax checks enabled. All seven MongoDB integration tests and the Chromium test pass. |
