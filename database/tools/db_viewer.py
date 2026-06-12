import psycopg2
import pandas as pd
import sys
import os

def view_db():
    conn = None
    try:
        # Connect to the PostgreSQL database
        conn = psycopg2.connect("postgresql://postgres:123@localhost:5432/webmodel")
        print("\n" + "="*50)
        print("          DOOM DATABASE VIEWER          ")
        print("="*50)

        # 1. View Users
        print("\n[1] REGISTERED USERS")
        print("-" * 20)
        query_users = "SELECT user_id, username, login_time, ip_address FROM users"
        df_users = pd.read_sql_query(query_users, conn)
        if df_users.empty:
            print("No users found.")
        else:
            print(df_users.to_string(index=False))

        # 2. View Conversations
        print("\n[2] PRIVATE CONVERSATIONS")
        print("-" * 20)
        query_convs = "SELECT id, user_id, title, created_at FROM conversations"
        df_convs = pd.read_sql_query(query_convs, conn)
        if df_convs.empty:
            print("No conversations found.")
        else:
            print(df_convs.to_string(index=False))

        # 3. View Files
        print("\n[3] ATTACHED FILES")
        print("-" * 20)
        query_files = "SELECT filename, file_type, conversation_id, status FROM files"
        df_files = pd.read_sql_query(query_files, conn)
        if df_files.empty:
            print("No files found.")
        else:
            print(df_files.to_string(index=False))

        print("\n" + "="*50)

    except Exception as e:
        print(f"An error occurred: {e}")
    finally:
        if conn is not None:
            conn.close()

if __name__ == "__main__":
    view_db()
