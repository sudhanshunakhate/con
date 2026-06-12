import sys
import os

# Add root directory to python path
root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.append(root_dir)
sys.path.append(os.path.join(root_dir, "backend"))

from database.schemas.connection import engine
from sqlalchemy import text

def add_session_token_column():
    try:
        with engine.connect() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS session_token VARCHAR;"))
            # SQLAlchemy 2.0 requires explicit commit for DDL in connection blocks sometimes
            connection.commit()
            print("Successfully added 'session_token' column to 'users' table!")
    except Exception as e:
        print(f"Error executing migration: {e}")

if __name__ == "__main__":
    add_session_token_column()
