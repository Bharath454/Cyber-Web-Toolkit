"""
Test script to verify authentication system works correctly
"""
import sqlite3
from werkzeug.security import generate_password_hash, check_password_hash

DB_PATH = 'users.db'

def hash_password(password):
    """Hash password using werkzeug's secure hashing"""
    return generate_password_hash(password)

def test_create_user():
    """Test creating a new user"""
    print("Testing user creation...")
    
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()

        username = "testuser"
        email = "test@example.com"
        password = "testpass123"
        password_hash = hash_password(password)
        
        cursor.execute('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
                      (username, email, password_hash))
        conn.commit()
        print(f"[OK] User '{username}' created successfully!")
        conn.close()
        return True
    except sqlite3.IntegrityError:
        print(f"[INFO] User already exists (this is expected if you ran the test before)")
        return False
    except Exception as e:
        print(f"[ERROR] {e}")
        return False

def test_verify_user():
    """Test verifying user credentials"""
    print("\nTesting user verification...")
    
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    username = "testuser"
    password = "testpass123"
    wrong_password = "wrongpassword"

    cursor.execute('SELECT password_hash FROM users WHERE username = ?', (username,))
    result = cursor.fetchone()
    
    if result:
        stored_hash = result[0]
        if check_password_hash(stored_hash, password):
            print(f"[OK] Login with correct password: SUCCESS")
        else:
            print(f"[ERROR] Login with correct password: FAILED")

        if not check_password_hash(stored_hash, wrong_password):
            print(f"[OK] Login with wrong password: REJECTED (correct behavior)")
        else:
            print(f"[ERROR] Login with wrong password: ACCEPTED (bug!)")
    else:
        print(f"[ERROR] User '{username}' not found in database")
    
    conn.close()

def show_all_users():
    """Display all users in the database"""
    print("\nAll users in database:")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT id, username, email, created_at FROM users')
    users = cursor.fetchall()
    
    if users:
        print(f"{'ID':<5} {'Username':<15} {'Email':<30} {'Created At'}")
        print("-" * 80)
        for user in users:
            print(f"{user[0]:<5} {user[1]:<15} {user[2]:<30} {user[3]}")
    else:
        print("No users found in database")
    
    conn.close()

if __name__ == "__main__":
    print("=" * 80)
    print("Authentication System Test")
    print("=" * 80)
    
    test_create_user()
    test_verify_user()
    show_all_users()
    
    print("\n" + "=" * 80)
    print("Test complete! You can now test in the browser:")
    print("1. Go to http://127.0.0.1:5000")
    print("2. Click 'Sign up'")
    print("3. Create an account")
    print("4. Login with the same credentials")
    print("=" * 80)
