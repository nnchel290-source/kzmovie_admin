from flask import Flask, request, session, jsonify, send_from_directory
from flask_session import Session
import sqlite3, bcrypt, os, time, random
from werkzeug.utils import secure_filename

FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'movies-admin', 'frontend'))
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), 'uploads')
POSTERS_DIR = os.path.join(UPLOAD_DIR, 'posters')
TRAILERS_DIR = os.path.join(UPLOAD_DIR, 'trailers')
DB_PATH = os.path.join(os.path.dirname(__file__), 'movies.db')

os.makedirs(POSTERS_DIR, exist_ok=True)
os.makedirs(TRAILERS_DIR, exist_ok=True)

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path='')
app.config['SECRET_KEY'] = 'movies_admin_secret_2024'
app.config['SESSION_TYPE'] = 'filesystem'
app.config['SESSION_FILE_DIR'] = os.path.join(os.path.dirname(__file__), 'flask_sessions')
app.config['UPLOAD_FOLDER'] = UPLOAD_DIR

os.makedirs(app.config['SESSION_FILE_DIR'], exist_ok=True)

Session(app)

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS genres (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        description TEXT
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS movies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        release_year INTEGER,
        genre_id INTEGER REFERENCES genres(id),
        poster_path TEXT,
        trailer_path TEXT
    )''')
    pw = bcrypt.hashpw(b'admin123', bcrypt.gensalt()).decode()
    c.execute("INSERT OR IGNORE INTO users (username, password_hash) VALUES ('admin', ?)", (pw,))
    conn.commit()
    conn.close()

init_db()

def require_auth(f):
    from functools import wraps
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('user_id'):
            return jsonify({'error': 'Unauthorized'}), 401
        return f(*args, **kwargs)
    return decorated

@app.route('/')
def index():
    return send_from_directory(FRONTEND_DIR, 'index.html')

@app.route('/uploads/<path:filename>')
def uploads(filename):
    return send_from_directory(UPLOAD_DIR, filename)

# AUTH
@app.route('/api/auth/me')
def auth_me():
    if session.get('user_id'):
        return jsonify({'loggedIn': True, 'username': session.get('username')})
    return jsonify({'loggedIn': False})

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    if not data or not data.get('username') or not data.get('password'):
        return jsonify({'error': 'Username and password required'}), 400
    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE username = ?', (data['username'],)).fetchone()
    conn.close()
    if not user or not bcrypt.checkpw(data['password'].encode(), user['password_hash'].encode()):
        return jsonify({'error': 'Invalid credentials'}), 401
    session['user_id'] = user['id']
    session['username'] = user['username']
    return jsonify({'message': 'Login successful', 'username': user['username']})

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out'})

# GENRES
@app.route('/api/genres', methods=['GET'])
@require_auth
def get_genres():
    conn = get_db()
    genres = conn.execute('SELECT * FROM genres ORDER BY id').fetchall()
    conn.close()
    return jsonify([dict(g) for g in genres])

@app.route('/api/genres/<int:gid>', methods=['GET'])
@require_auth
def get_genre(gid):
    conn = get_db()
    g = conn.execute('SELECT * FROM genres WHERE id = ?', (gid,)).fetchone()
    conn.close()
    if not g: return jsonify({'error': 'Not found'}), 404
    return jsonify(dict(g))

@app.route('/api/genres', methods=['POST'])
@require_auth
def create_genre():
    data = request.json
    if not data or not data.get('name'):
        return jsonify({'error': 'Name is required'}), 400
    try:
        conn = get_db()
        conn.execute('INSERT INTO genres (name, description) VALUES (?, ?)', (data['name'], data.get('description')))
        conn.commit()
        g = conn.execute('SELECT * FROM genres WHERE name = ?', (data['name'],)).fetchone()
        conn.close()
        return jsonify(dict(g)), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Genre name already exists'}), 400

@app.route('/api/genres/<int:gid>', methods=['PUT'])
@require_auth
def update_genre(gid):
    data = request.json
    if not data or not data.get('name'):
        return jsonify({'error': 'Name is required'}), 400
    try:
        conn = get_db()
        conn.execute('UPDATE genres SET name = ?, description = ? WHERE id = ?', (data['name'], data.get('description'), gid))
        conn.commit()
        g = conn.execute('SELECT * FROM genres WHERE id = ?', (gid,)).fetchone()
        conn.close()
        if not g: return jsonify({'error': 'Not found'}), 404
        return jsonify(dict(g))
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Genre name already exists'}), 400

@app.route('/api/genres/<int:gid>', methods=['DELETE'])
@require_auth
def delete_genre(gid):
    conn = get_db()
    count = conn.execute('SELECT COUNT(*) FROM movies WHERE genre_id = ?', (gid,)).fetchone()[0]
    if count > 0:
        conn.close()
        return jsonify({'error': 'Cannot delete genre: it has movies attached'}), 400
    conn.execute('DELETE FROM genres WHERE id = ?', (gid,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Deleted'})

# MOVIES
@app.route('/api/movies', methods=['GET'])
@require_auth
def get_movies():
    query = 'SELECT m.*, g.name as genre_name FROM movies m LEFT JOIN genres g ON m.genre_id = g.id WHERE 1=1'
    params = []
    if request.args.get('search'):
        query += ' AND m.title LIKE ?'
        params.append(f"%{request.args['search']}%")
    if request.args.get('genre_id'):
        query += ' AND m.genre_id = ?'
        params.append(request.args['genre_id'])
    if request.args.get('year_from'):
        query += ' AND m.release_year >= ?'
        params.append(request.args['year_from'])
    if request.args.get('year_to'):
        query += ' AND m.release_year <= ?'
        params.append(request.args['year_to'])
    query += ' ORDER BY m.id DESC'
    conn = get_db()
    movies = conn.execute(query, params).fetchall()
    conn.close()
    return jsonify([dict(m) for m in movies])

@app.route('/api/movies/<int:mid>', methods=['GET'])
@require_auth
def get_movie(mid):
    conn = get_db()
    m = conn.execute('SELECT m.*, g.name as genre_name FROM movies m LEFT JOIN genres g ON m.genre_id = g.id WHERE m.id = ?', (mid,)).fetchone()
    conn.close()
    if not m: return jsonify({'error': 'Not found'}), 404
    return jsonify(dict(m))

def save_file(file, folder, subfolder):
    if not file or file.filename == '':
        return None
    filename = secure_filename(file.filename)
    unique = f"{int(time.time())}_{random.randint(1000,9999)}_{filename}"
    file.save(os.path.join(folder, unique))
    return f"/uploads/{subfolder}/{unique}"

def delete_file(path):
    if not path: return
    rel = path.replace('/uploads/', '').replace('/', os.sep)
    full = os.path.join(UPLOAD_DIR, rel)
    if os.path.exists(full):
        os.remove(full)

@app.route('/api/movies', methods=['POST'])
@require_auth
def create_movie():
    title = request.form.get('title')
    if not title:
        return jsonify({'error': 'Title is required'}), 400
    poster_path = save_file(request.files.get('poster'), POSTERS_DIR, 'posters')
    trailer_path = save_file(request.files.get('trailer'), TRAILERS_DIR, 'trailers')
    conn = get_db()
    cur = conn.execute(
        'INSERT INTO movies (title, description, release_year, genre_id, poster_path, trailer_path) VALUES (?,?,?,?,?,?)',
        (title, request.form.get('description'), request.form.get('release_year') or None,
         request.form.get('genre_id') or None, poster_path, trailer_path)
    )
    conn.commit()
    m = conn.execute('SELECT * FROM movies WHERE id = ?', (cur.lastrowid,)).fetchone()
    conn.close()
    return jsonify(dict(m)), 201

@app.route('/api/movies/<int:mid>', methods=['PUT'])
@require_auth
def update_movie(mid):
    conn = get_db()
    existing = conn.execute('SELECT * FROM movies WHERE id = ?', (mid,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({'error': 'Not found'}), 404
    title = request.form.get('title')
    if not title:
        conn.close()
        return jsonify({'error': 'Title is required'}), 400
    poster_path = existing['poster_path']
    trailer_path = existing['trailer_path']
    if request.files.get('poster') and request.files['poster'].filename:
        delete_file(poster_path)
        poster_path = save_file(request.files['poster'], POSTERS_DIR, 'posters')
    if request.files.get('trailer') and request.files['trailer'].filename:
        delete_file(trailer_path)
        trailer_path = save_file(request.files['trailer'], TRAILERS_DIR, 'trailers')
    conn.execute(
        'UPDATE movies SET title=?, description=?, release_year=?, genre_id=?, poster_path=?, trailer_path=? WHERE id=?',
        (title, request.form.get('description'), request.form.get('release_year') or None,
         request.form.get('genre_id') or None, poster_path, trailer_path, mid)
    )
    conn.commit()
    m = conn.execute('SELECT * FROM movies WHERE id = ?', (mid,)).fetchone()
    conn.close()
    return jsonify(dict(m))

@app.route('/api/movies/<int:mid>', methods=['DELETE'])
@require_auth
def delete_movie(mid):
    conn = get_db()
    m = conn.execute('SELECT * FROM movies WHERE id = ?', (mid,)).fetchone()
    if not m:
        conn.close()
        return jsonify({'error': 'Not found'}), 404
    delete_file(m['poster_path'])
    delete_file(m['trailer_path'])
    conn.execute('DELETE FROM movies WHERE id = ?', (mid,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Deleted'})

if __name__ == '__main__':
    app.run(debug=True, port=3000)