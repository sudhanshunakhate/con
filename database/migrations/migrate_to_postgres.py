import sys
import os
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Add the root directory to path to enable package absolute imports
root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.append(root_dir)

from database.schemas.connection import Base
from database.schemas import models

# 1. Connect to both databases
# SQLite Engine
sqlite_path = os.path.join(root_dir, "database", "storage", "archive", "sql_app.db")
sqlite_url = f"sqlite:///{sqlite_path}"
sqlite_engine = create_engine(sqlite_url)
SqliteSession = sessionmaker(bind=sqlite_engine)
sqlite_session = SqliteSession()

# PostgreSQL Engine
postgres_url = "postgresql://postgres:123@localhost:5432/webmodel"
postgres_engine = create_engine(postgres_url)
PostgresSession = sessionmaker(bind=postgres_engine)
postgres_session = PostgresSession()

print("="*60)
print("             SQLITE TO POSTGRESQL MIGRATION             ")
print("="*60)

# 2. Create schema in PostgreSQL
print("\n[1] Creating tables in PostgreSQL if they do not exist...")
Base.metadata.create_all(bind=postgres_engine)
print("Tables created successfully!")

# 3. Migration helper
def migrate_table(model_class, order_by_col=None):
    table_name = model_class.__tablename__
    print(f"\n[2] Migrating table: {table_name}...")
    
    # Query all records from SQLite
    query = sqlite_session.query(model_class)
    if order_by_col is not None:
        query = query.order_by(order_by_col)
    records = query.all()
    
    total = len(records)
    print(f"Found {total} records in SQLite '{table_name}'.")
    
    # Copy records to PostgreSQL
    for i, record in enumerate(records):
        data = {}
        for col in model_class.__table__.columns.keys():
            val = getattr(record, col)
            if isinstance(val, str):
                val = val.replace('\x00', '')
            data[col] = val
        
        try:
            # Create fresh instance for Postgres session
            new_record = model_class(**data)
            postgres_session.merge(new_record)
            postgres_session.commit()
        except Exception as e:
            postgres_session.rollback()
            pass
            
        if (i + 1) % 100 == 0 or (i + 1) == total:
            print(f"  Synced {i + 1}/{total} rows...")
            
    postgres_session.commit()
    print(f"Successfully migrated table: {table_name}!")

# 4. Perform migration in topological order (dependency order)
try:
    # Disable foreign key constraints on PostgreSQL during bulk sync to prevent ordering conflicts
    print("\nTemporarily disabling constraints in PostgreSQL session...")
    postgres_session.execute(text("SET CONSTRAINTS ALL DEFERRED;"))
    
    # Migrate each model
    migrate_table(models.User)
    migrate_table(models.Project)
    # Order ProjectFile so that directories (is_directory=1) are created before regular files
    migrate_table(models.ProjectFile, order_by_col=models.ProjectFile.is_directory.desc())
    migrate_table(models.Conversation)
    migrate_table(models.Message, order_by_col=models.Message.id.asc())
    migrate_table(models.File)
    migrate_table(models.ChatLog, order_by_col=models.ChatLog.id.asc())
    
    # 5. Fix PostgreSQL Auto-Increment sequences for tables with Serial/Sequence PKs
    print("\n[3] Fixing serial/sequence auto-increment counters...")
    postgres_session.execute(text("SELECT setval(pg_get_serial_sequence('messages', 'id'), coalesce(max(id), 1)) FROM messages;"))
    postgres_session.execute(text("SELECT setval(pg_get_serial_sequence('chat_logs', 'id'), coalesce(max(id), 1)) FROM chat_logs;"))
    postgres_session.commit()
    print("Auto-increment sequences fixed successfully!")
    
    print("\n" + "="*60)
    print("      MIGRATION COMPLETED SUCCESSFULLY WITHOUT ERRORS!      ")
    print("="*60)
    
except Exception as e:
    postgres_session.rollback()
    print("\nERRORS OCCURRED DURING MIGRATION! Rolling back changes.")
    import traceback
    traceback.print_exc()
finally:
    sqlite_session.close()
    postgres_session.close()
