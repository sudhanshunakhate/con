import uuid
import sys
import os
from datetime import datetime

# Add root directory to python path
root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.append(root_dir)
sys.path.append(os.path.join(root_dir, "backend"))

from database.schemas.connection import SessionLocal
from database.schemas import models
from main import get_password_hash

db = SessionLocal()
# Get admin password from environment variable to ensure zero hardcoded passwords in code
admin_pw = os.environ.get("ADMIN_PASSWORD")
if not admin_pw:
    import getpass
    if sys.stdin.isatty():
        admin_pw = getpass.getpass("Enter Admin Password: ")
    else:
        raise ValueError("ADMIN_PASSWORD environment variable must be set!")

admin_id = str(uuid.uuid4())
hashed_pw = get_password_hash(admin_pw)

admin_user = models.User(
    user_id=admin_id,
    username="admin",
    email="admin@cognitivesystem.com",
    password=hashed_pw,
    role="admin",
    login_time=datetime.utcnow(),
    ip_address="127.0.0.1"
)
db.add(admin_user)
db.commit()
db.close()
print("Admin created!")
