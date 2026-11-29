# sanction-review-ui

React (Vite) desk for the L3 sanctions officer. It only calls `sanction-review-service`; synthetic data only.

| Screen | What it does | Service call |
|---|---|---|
| Sign in | Pick a seeded reviewer (alice, bob, viewer1, analyst1) or paste a JWT | `POST /dev/token`, `GET /me` |
| Queue | Filter by status / tier / AI level / validation / mine, search, page, click a row | `GET /cases` |
| AI-cleared strip | Counts of payments the AI released: in total, need validation, AI was right, AI was wrong, by L1 / L2 (click a count to filter) | `GET /ai-cleared/summary` |
| Case | Payment, reasons, hits, AI case pack, cited clauses, draft RFI, timeline | `GET /cases/{id}` (keeps the `ETag`) |
| Claim / Release | Take the case or give it back | `POST .../claim`, `POST .../release-claim` |
| Decision | RELEASE / REJECT / BLOCK / REQUEST_INFO (QA cases: QA_CONFIRM / QA_ESCALATE), then follows the answer | `POST .../decisions`, `GET .../decisions/{id}` |
| Live | Queue and case reload by themselves when something changes | `GET /stream` (SSE) |

How the decision button behaves (the part that is easy to get wrong):
* `If-Match` is the ETag of the case you are looking at; a `412` reloads the case and tells the officer to look again.
* The `Idempotency-Key` is made once per attempt and kept after a network error, so pressing the button again cannot decide twice.
* `202` is shown as "saved and queued", never as done. Done is `APPLIED`; `NOT_APPLIED` shows the reason in plain words; `NO_RESPONSE` says the case stays locked.
* Buttons follow the role from `/me`: viewers see everything and can do nothing.

## Run

Docker (whole system, from the repo root): `docker compose up -d --build sanction-review-ui` then open http://localhost:5173.
nginx serves the UI and forwards `/api` and `/dev` to the review service, so there is no CORS to set up.

Development: `npm install` then `npm run dev` (Vite on :5173, forwards to http://localhost:8084; set `REVIEW_URL` to change it).

Demo cases when the queue is empty: `.\seed-demo-cases.ps1` (publishes 3 synthetic `review.requested.v1` events).
The real orchestrator does not know these payments: it sends the decision to its dead-letter topic and never answers, so the UI ends at `NO_RESPONSE` after 60 s (this also shows that path). Cases created by real payments (transaction generator / payment mock) get `APPLIED`.

## Known limits
* The dev sign-in needs `REVIEW_DEV_AUTH=true` (on in the local compose file only). The token is kept in `sessionStorage`.
* No automated UI tests yet; the REST contract is covered by the service's 28 integration tests.
