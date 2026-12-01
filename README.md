# PathWise — V1 deployed (app repo)
**V1 data is synthetic. Demo only, not verified street-safety guidance.**

Model repo: https://github.com/gracebaik/pathwise-model
Database table (PostgreSQL): `public.complaints`

## Stage A — required no-model commit
This version contains no model training, inference, or evaluation files.
It shows 1–3 rows and columns from `public.complaints`.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
# set DATABASE_URL in local .env (never commit .env)
python app.py
```
Open http://localhost:8080 . Ensure the sample loads. If you see a DB error,
verify Railway's table and connection value. Then commit and push this checkpoint.

## Railway
Deploy this repository as a GitHub service inside the Railway project containing
Postgres. Set `DATABASE_URL` to a reference to that service's `DATABASE_URL`.
Generate a domain under Settings → Networking. The Dockerfile listens on `$PORT`.
