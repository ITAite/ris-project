"""
Root-level conftest: ensure environment variables are correct BEFORE any
app module is imported. The system environment may leak an unusable
DATABASE_URL (e.g. 'file:/home/z/my-project/db/custom.db' from a different
project) — we need to override it before SQLAlchemy reads it.
"""
import os
import sys

# Force DATABASE_URL to a placeholder; the actual test DB URL is set in
# tests/conftest.py via TEST_DATABASE_URL or pgserver.
os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+asyncpg://postgres@/postgres?host=/tmp/ris_pgtest_placeholder"
)

# Make sure the backend app package is on sys.path
HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
