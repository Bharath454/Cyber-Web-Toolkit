import os
import hashlib
import sqlite3
from datetime import datetime
from flask import Blueprint, render_template, request, jsonify, session, redirect, url_for
from werkzeug.utils import secure_filename
from functools import wraps

file_integrity_bp = Blueprint('file_integrity', __name__, template_folder='templates', static_folder='static')

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

def login_required_api(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'username' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated

def get_db():
    conn = sqlite3.connect("integrity.db")
    conn.row_factory = sqlite3.Row

    conn.execute("""
        CREATE TABLE IF NOT EXISTS files (
            filename TEXT PRIMARY KEY,
            baseline_hash TEXT,
            last_hash TEXT,
            size INTEGER,
            last_checked TEXT
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            filename TEXT,
            hash TEXT,
            size INTEGER,
            status TEXT,
            time TEXT
        )
    """)
    return conn

def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(4096), b""):
            h.update(chunk)
    return h.hexdigest()

@file_integrity_bp.route("/")
@login_required_api
def index():
    conn = get_db()
    files = conn.execute("SELECT * FROM files").fetchall()
    conn.close()
    return render_template("integrity.html", files=files)

@file_integrity_bp.route("/upload", methods=["POST"])
@login_required_api
def upload():
    import re
    if "file" not in request.files:
        return jsonify(error="No file"), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify(error="Empty filename"), 400

    original_filename = secure_filename(file.filename)
    if original_filename == "":
        return jsonify(error="Invalid filename"), 400

    target_filename = request.form.get("baseline_filename")
    
    if not target_filename:

        base_name, ext = os.path.splitext(original_filename)
        base_name = re.sub(r'_\d+$', '', base_name)
        target_filename = base_name + ext

    path = os.path.join(UPLOAD_DIR, original_filename)
    file.save(path)

    size = os.path.getsize(path)
    new_hash = sha256(path)
    time_str = datetime.now().strftime("%b %d, %Y %I:%M:%S %p")

    conn = get_db()
    cur = conn.cursor()

    row = cur.execute(
        "SELECT baseline_hash FROM files WHERE filename=?",
        (target_filename,)
    ).fetchone()

    if not row:
        status = "Original"
        cur.execute("""
            INSERT INTO files
            VALUES (?, ?, ?, ?, ?)
        """, (target_filename, new_hash, new_hash, size, time_str))
    else:
        status = "Verified" if new_hash == row["baseline_hash"] else "Modified"
        cur.execute("""
            UPDATE files
            SET last_hash=?, size=?, last_checked=?
            WHERE filename=?
        """, (new_hash, size, time_str, target_filename))

    cur.execute("""
        INSERT INTO history
        (filename, hash, size, status, time)
        VALUES (?, ?, ?, ?, ?)
    """, (target_filename, new_hash, size, status, time_str))

    conn.commit()
    conn.close()
    return jsonify(success=True)

@file_integrity_bp.route("/history/<filename>")
def history(filename):
    conn = get_db()
    rows = conn.execute("""
        SELECT * FROM history
        WHERE filename=?
        ORDER BY id DESC
    """, (filename,)).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@file_integrity_bp.route("/clear_history", methods=["POST"])
def clear_history():
    filename = request.json["filename"]

    conn = get_db()
    cur = conn.cursor()
    cur.execute("DELETE FROM history WHERE filename=?", (filename,))
    cur.execute("DELETE FROM files WHERE filename=?", (filename,))
    conn.commit()
    conn.close()

    try:
        os.remove(os.path.join(UPLOAD_DIR, filename))
    except FileNotFoundError:
        pass

    return jsonify(success=True)
