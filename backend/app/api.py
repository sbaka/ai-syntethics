"""HTTP routes under ``/api``."""

from fastapi import APIRouter

from app.models import Patient, Visit, VisitSummary
from app.record import get_visit, load_patient, load_visits

router = APIRouter(prefix="/api")


@router.get("/patient")
def patient() -> Patient:
    return load_patient()


@router.get("/visits")
def visits() -> list[VisitSummary]:
    return [
        VisitSummary(id=v.id, date=v.date, visit_type=v.visit_type, clinician=v.clinician)
        for v in load_visits()
    ]


@router.get("/visits/{visit_id}")
def visit(visit_id: str) -> Visit:
    return get_visit(visit_id)
