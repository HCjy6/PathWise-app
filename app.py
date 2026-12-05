"""Minimal pre-model PathWise app: sample three rows/columns from public.complaints.
No training code, centroids, or model imports belong in this checkpoint.
"""
import os
from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory
from prediction import classify_segment
from dotenv import load_dotenv
from psycopg2 import connect, sql
from walking_routes import walking_routes_bp

load_dotenv()
app = Flask(__name__)
app.register_blueprint(walking_routes_bp)
TABLE = 'complaints'
DIST = Path(__file__).resolve().parent / 'frontend' / 'dist'

@app.get('/')
def index():
    """Serve the Vite production build. Development UI is the Vite dev server."""
    index_file = DIST / 'index.html'
    if not index_file.is_file():
        return ('Frontend build is missing. Use the Vite dev server, or run npm run build in frontend/.',
                503, {'Content-Type': 'text/plain; charset=utf-8'})
    return send_from_directory(DIST, 'index.html')

@app.get('/health')
def health():
    return jsonify({'status':'ok'})

@app.get('/api/sample')
def sample():
    """Select up to three actual columns without guessing their names.
    Only this approved public table is read; secrets stay in DATABASE_URL.
    """
    db_url=os.environ.get('DATABASE_URL')
    if not db_url:
        return jsonify({'error':'DATABASE_URL is not set for this app service.'}),503
    try:
        with connect(db_url, connect_timeout=7) as conn:
            with conn.cursor() as cur:
                cur.execute("""SELECT column_name FROM information_schema.columns
                               WHERE table_schema = 'public' AND table_name = %s
                               ORDER BY ordinal_position LIMIT 3""",(TABLE,))
                cols=[row[0] for row in cur.fetchall()]
                if not cols:
                    return jsonify({'error':'public.complaints was not found or has no readable columns.'}),503
                query=sql.SQL('SELECT {} FROM {}.{} LIMIT 3').format(
                    sql.SQL(', ').join(map(sql.Identifier,cols)),
                    sql.Identifier('public'), sql.Identifier(TABLE))
                cur.execute(query)
                rows=cur.fetchall()
        return jsonify({'columns':cols,'rows':[[str(v) if v is not None else '' for v in row] for row in rows]})
    except Exception:
        app.logger.exception('Cannot read sample from complaints')
        return jsonify({'error':'Could not read sample. Verify DATABASE_URL and public.complaints.'}),503

@app.post('/api/segment')
def segment():
    """Button invokes frozen centroid inference; no data fitting/evaluation here."""
    body=request.get_json(silent=True)
    if not isinstance(body,dict):
        return jsonify({'error':'Please submit five numeric fields as JSON.'}),400
    try:
        result=classify_segment(body)
        return jsonify(result)
    except (ValueError,KeyError,TypeError) as exc:
        return jsonify({'error':str(exc)}),400
    except Exception:
        app.logger.exception('Cannot classify segment')
        return jsonify({'error':'Model configuration unavailable.'}),503

@app.get('/<path:filename>')
def frontend_asset(filename):
    """Built JS/CSS from frontend/dist. Registered after /api so those routes stay exact."""
    return send_from_directory(DIST, filename)

if __name__=='__main__':
    app.run(host='0.0.0.0',port=int(os.getenv('PORT','8080')))
