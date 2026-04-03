from flask import Flask, render_template, session, redirect, url_for, request, flash, jsonify, send_file
from functools import wraps
from werkzeug.security import generate_password_hash, check_password_hash
import sqlite3
import os
import re
import json
import shutil
from datetime import datetime

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', os.urandom(24).hex())
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024 # 50 MB limit

DB_PATH = 'users.db'

def get_db():
    """Get a database connection with timeout to prevent locking issues"""
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Initialize the users database"""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

def hash_password(password):
    """Hash password using werkzeug's secure hashing (pbkdf2)"""
    return generate_password_hash(password)

def verify_user(username, password):
    """Verify user credentials against database"""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('SELECT password_hash FROM users WHERE username = ?', (username,))
        result = cursor.fetchone()
        conn.close()
        
        if result:
            stored_hash = result[0]
            return check_password_hash(stored_hash, password)
        return False
    except sqlite3.OperationalError as e:
        print(f"Database error during login: {e}")
        return False

def create_user(username, email, password):
    """Create a new user in the database"""
    try:
        conn = get_db()
        cursor = conn.cursor()
        password_hash = hash_password(password)
        cursor.execute('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
                      (username, email, password_hash))
        conn.commit()
        conn.close()
        return True, "Account created successfully!"
    except sqlite3.IntegrityError:
        return False, "Username or email already exists"
    except Exception as e:
        return False, f"Error creating account: {str(e)}"

init_db()

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'username' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

@app.route('/', methods=['GET', 'POST'])
def login():
    error = None
    if request.method == 'POST':
        username = request.form['username']
        password = request.form['password']
        
        if verify_user(username, password):
            session['username'] = username
            return redirect(url_for('dashboard'))
        else:
            error = "Invalid username or password"
    return render_template('login.html', error=error)

@app.route('/signup', methods=['GET', 'POST'])
def signup():
    error = None
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        email = request.form.get('email', '').strip()
        password = request.form.get('password', '')

        if not username or not email or not password:
            error = "All fields are required"
        elif len(username) < 3:
            error = "Username must be at least 3 characters"
        elif not re.match(r'^[\w.+-]+@[\w-]+\.[\w.]+$', email):
            error = "Please enter a valid email address"
        elif len(password) < 6:
            error = "Password must be at least 6 characters"
        else:
            success, message = create_user(username, email, password)
            if success:
                flash('Account created successfully! Please login.', 'success')
                return redirect(url_for('login'))
            else:
                error = message

    return render_template('signup.html', error=error)

@app.route('/logout')
def logout():
    session.pop('username', None)
    return redirect(url_for('login'))

@app.route('/dashboard')
@login_required
def dashboard():
    return render_template('dashboard.html', username=session.get('username', 'User'))

from metadata_scanner.app import metadata_bp
from qr_detector.app import qr_bp
from file_integrity.app import file_integrity_bp

app.register_blueprint(metadata_bp, url_prefix='/metadata')
app.register_blueprint(qr_bp, url_prefix='/qr')
app.register_blueprint(file_integrity_bp, url_prefix='/integrity')

@app.route('/crypto_lab')
@login_required
def crypto_lab():
    return render_template('crypto_lab.html')

@app.route('/metadata_scanner')
@login_required
def metadata_scanner_page():
    return redirect(url_for('metadata.metadata_index'))

@app.route('/qr_detector')
@login_required
def qr_detector_page():
    return redirect(url_for('qr.index'))

@app.route('/file_integrity')
@login_required
def file_integrity_page():
    return redirect(url_for('file_integrity.index'))

@app.route('/api/health')
def api_health():
    return jsonify({'status': 'ok', 'server': 'running', 'timestamp': datetime.now().isoformat()})

@app.route('/api/settings/update', methods=['POST'])
@login_required
def api_settings_update():
    data = request.get_json()
    field = data.get('field')
    value = data.get('value')
    username = session.get('username')

    if not field or not value:
        return jsonify({'success': False, 'message': 'Missing field or value'})

    try:
        conn = get_db()
        cursor = conn.cursor()

        if field == 'username':
            if len(value) < 3:
                return jsonify({'success': False, 'message': 'Username must be at least 3 characters'})
            cursor.execute('UPDATE users SET username = ? WHERE username = ?', (value, username))
            session['username'] = value

        elif field == 'email':
            if not re.match(r'^[\w.+-]+@[\w-]+\.[\w.]+$', value):
                return jsonify({'success': False, 'message': 'Invalid email format'})
            cursor.execute('UPDATE users SET email = ? WHERE username = ?', (value, username))

        elif field == 'password':
            if len(value) < 6:
                return jsonify({'success': False, 'message': 'Password must be at least 6 characters'})
            pw_hash = generate_password_hash(value)
            cursor.execute('UPDATE users SET password_hash = ? WHERE username = ?', (pw_hash, username))

        else:
            return jsonify({'success': False, 'message': 'Unknown field'})

        conn.commit()
        conn.close()
        return jsonify({'success': True, 'message': f'{field.capitalize()} updated successfully!'})

    except sqlite3.IntegrityError:
        return jsonify({'success': False, 'message': f'That {field} is already taken'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)})

@app.route('/api/settings/delete-uploads', methods=['POST'])
@login_required
def api_delete_uploads():
    upload_dir = os.path.join(os.path.dirname(__file__), 'uploads')
    try:
        if os.path.exists(upload_dir):
            for f in os.listdir(upload_dir):
                fp = os.path.join(upload_dir, f)
                if os.path.isfile(fp):
                    os.remove(fp)
        return jsonify({'success': True, 'message': 'All uploaded files deleted'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)})

@app.route('/api/settings/export-logs')
@login_required
def api_export_logs():
    logs = {
        'exported_at': datetime.now().isoformat(),
        'exported_by': session.get('username'),
        'app_version': '1.0.0',
        'scans': []
    }
    tmp_path = os.path.join(os.path.dirname(__file__), 'scan_logs_export.json')
    with open(tmp_path, 'w') as f:
        json.dump(logs, f, indent=2)
    return send_file(tmp_path, as_attachment=True, download_name='cwt_scan_logs.json')

if __name__ == '__main__':
    app.run(debug=True)
