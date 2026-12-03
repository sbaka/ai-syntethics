"""Load the synthetic patient record from ``data/``.

Files are read once on first use and cached for the life of the process.
"""

from functools import cache

from fastapi import HTTPException

from app.config import settings
from app.models import Patient, Visit


@cache
def load_patient() -> Patient:
    path = settings.data_dir / "patient.json"
    return Patient.model_validate_json(path.read_text(encoding="utf-8"))


@cache
def _visits() -> tuple[Visit, ...]:
    paths = sorted((settings.data_dir / "visits").glob("visit-*.json"))
    visits = [Visit.model_validate_json(p.read_text(encoding="utf-8")) for p in paths]
    return tuple(sorted(visits, key=lambda v: v.date))


def load_visits() -> list[Visit]:
    """All visits, sorted by date ascending."""
    return list(_visits())


def get_visit(visit_id: str) -> Visit:
    """Return one visit by ID. Raises a 404 HTTPException if it doesn't exist."""
    for visit in _visits():
        if visit.id == visit_id:
            return visit
    raise HTTPException(status_code=404, detail=f"Visit not found: {visit_id}")
