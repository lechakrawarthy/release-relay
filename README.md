# Release Relay

Release Relay gives a small software team one place to answer a concrete question before deploying. **Which checks have passed, what is still blocking approval, and what do we do if the release goes wrong?**

![Checkout release with a blocked payment smoke test](docs/release-board.png)

## What it does

- Create a release with a service, version, owner, required and optional checks, and a rollback plan.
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
2. Use **Record no-go** and enter a reason. Open the blocked check, select **Passed**, then add evidence such as “Staging retry returned one authorization.”
3. Record a go decision. Open **Activity** to see the original failure, the no-go decision, the rerun and the approval.
4. Use **Record rollback** to enter the result of a simulated rollback. Reload the page to verify the decision was saved.

![Activity log after the failed check was resolved and the release was approved](docs/decision-history.png)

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
| `POST /api/releases/:id/decisions` | Record a go, no-go, or rollback decision. |

## Tests

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The integration suite starts a disposable MongoDB process and checks invalid data, missing records, required and optional checks, decision transitions, persistence, stale revisions, and concurrent writes. The browser test runs the built app through the checkout scenario, verifies persistence after reload, checks that the mobile layout fits, and creates a release. The first test run downloads a MongoDB binary if it is missing.

## Known limitations

- This assessment app assumes a trusted local workspace. Actor names are manually entered. Authentication and role-based permissions would be needed for verified approvals in a shared deployment.
- Evidence is provided by people. Release Relay does not query CI or run deployments or rollbacks.
- An approved release locks its checks. A subsequent attempt after rollback is tracked as a new release.
- The activity log retains the latest 100 entries and is intended for review within the app.

## Code0 usage

The CodeZero VS Code extension was installed and signed in. The three assessment activities are pending verification. [CodeZero on the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=frigga.code0)
