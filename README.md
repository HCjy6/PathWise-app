# PathWise — V1 deployed (app repo)
The app uses **synthetic** street-segment data and shows demo-only patterns.
Do not interpret the classification as actual route-safety advice.

- Source fitting/evaluation model repo: https://github.com/gracebaik/pathwise-model
- Data used for K-means: `street_segments.csv` (300 synthetic records)
- Database sample table: PostgreSQL `public.complaints`

## Run locally
Use two terminals.

Terminal 1 — backend:
```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
# create local .env with DATABASE_URL copied securely from Railway public connection URL
python app.py
```

Terminal 2 — frontend:
```bash
cd frontend && npm install && npm run dev
```

Open the Vite URL (usually http://localhost:5173) and click **Classify simulated segment**.
The dev server proxies `/api` to Flask on port 8080.
You should see a pattern name and demo decision. The database sample works only if
`DATABASE_URL` points to Postgres with rows in `public.complaints`.

## Separation from model repo
The app does not fit K-means, run train/test splits, generate the elbow plot,
or load the 300-row dataset. It only reads `fitted_model.json`, normalizes five
inputs, finds the closest centroid, and applies the model repo's decision rule.

For a faithful artifact regenerate `fitted_model.json` in the model repo using
`export_frozen_model.py` and copy it here. The included JSON was built from a
deterministic reproduction of that repository's synthetic dataset.

## Deploy on Railway
1. Keep the team app and PostgreSQL services in the same Railway project.
2. App service → Variables → reference `DATABASE_URL` from `Postgres.DATABASE_URL`
   (only if your database service is actually named `Postgres`).
3. Generate a public domain for the **app service**.
4. Test the public page, database sample, and button-triggered classification.
