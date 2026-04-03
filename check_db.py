import sqlite3
import os

DB_PATH = 'users.db'
print(f"DB exists: {os.path.exists(DB_PATH)}")
print(f"DB size: {os.path.getsize(DB_PATH)} bytes")

conn = sqlite3.connect(DB_PATH)
c = conn.cursor()

c.execute("SELECT name FROM sqlite_master WHERE type='table'")
print(f"Tables: {c.fetchall()}")

try:
    c.execute("SELECT id, username, email, created_at FROM users")
    rows = c.fetchall()
    print(f"Total users: {len(rows)}")
    for row in rows:
        print(f"  ID={row[0]}, username={row[1]}, email={row[2]}, created={row[3]}")
except Exception as e:
    print(f"Error reading users: {e}")

conn.close()
