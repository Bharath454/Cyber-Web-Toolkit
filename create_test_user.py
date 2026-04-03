import sqlite3
from werkzeug.security import generate_password_hash

DB_PATH = 'users.db'

username = "admin"
email = "admin@cyber.com"
password = "admin123"

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

cursor.execute('SELECT id FROM users WHERE username = ?', (username,))
if cursor.fetchone():

    pw_hash = generate_password_hash(password)
    cursor.execute('UPDATE users SET password_hash = ? WHERE username = ?', (pw_hash, username))
    print(f"Password reset for existing user '{username}'")
else:
    pw_hash = generate_password_hash(password)
    cursor.execute('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
                   (username, email, pw_hash))
    print(f"Created new user '{username}'")

conn.commit()

cursor.execute('SELECT id, username, email FROM users')
print("\nAll users in database:")
for row in cursor.fetchall():
    print(f"  ID={row[0]}, username={row[1]}, email={row[2]}")

conn.close()
print(f"\n--- You can now login with ---")
print(f"Username: {username}")
print(f"Password: {password}")
