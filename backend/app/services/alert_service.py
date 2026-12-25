"""Alert listing and resolution."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models import Alert
from app.services.dashboard_service import serialize_alert
from app.services.errors import NotFoundError


def list_alerts(db: Session, status: str | None = None, severity: str | None = None) -> dict:
    query = db.query(Alert)
    if status:
        query = query.filter(Alert.status == status)
    if severity:
        query = query.filter(Alert.severity == severity)
    alerts = query.order_by(Alert.created_at.desc(), Alert.id.desc()).all()
    active_count = db.query(Alert).filter(Alert.status == "active").count()
    return {
        "count": len(alerts),
        "active_count": active_count,
        "alerts": [serialize_alert(a) for a in alerts],
    }


def resolve_alert(db: Session, alert_id: int) -> dict:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFoundError(f"Alert not found: {alert_id}")
    alert.status = "resolved"
    alert.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(alert)
    return serialize_alert(alert)
