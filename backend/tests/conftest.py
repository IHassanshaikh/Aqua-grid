"""Pytest configuration: use an isolated seeded AquaCity test database."""

from __future__ import annotations

import os
from pathlib import Path

import pytest

TEST_DB_PATH = Path(__file__).resolve().parent / "test_aquagrid.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.seed.seed_city import seed_database  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def seeded_database():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db, reset=True)
    yield
    engine.dispose()
    TEST_DB_PATH.unlink(missing_ok=True)
