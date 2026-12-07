from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AnalyticsEvent, Booking, SystemLog
from app.routers.admin import verify_admin_key

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


class EventItem(BaseModel):
    sessionId: str = Field(..., min_length=8, max_length=64, pattern=r"^[a-zA-Z0-9\-_]+$")
    eventType: str = Field(..., min_length=2, max_length=50, pattern=r"^[a-zA-Z0-9_\-]+$")
    eventLabel: str | None = Field(default=None, max_length=120)
    durationSec: int = Field(default=0, ge=0, le=7200)
    deviceType: str = Field(default="desktop", pattern=r"^(mobile|desktop|tablet)$")
    utmSource: str | None = Field(default=None, max_length=100)
    utmCampaign: str | None = Field(default=None, max_length=100)


class EventBatch(BaseModel):
    events: list[EventItem] = Field(..., min_length=1, max_length=30)


class ClientErrorCreate(BaseModel):
    message: str = Field(..., min_length=2, max_length=500)
    details: str | None = Field(default=None, max_length=2000)
    urlPath: str | None = Field(default=None, max_length=200)


@router.post("/track", status_code=status.HTTP_204_NO_CONTENT)
async def track_events(
    payload: EventBatch,
    db: AsyncSession = Depends(get_db),
) -> None:
    now_utc = datetime.now(timezone.utc)
    records = [
        AnalyticsEvent(
            session_id=item.sessionId,
            event_type=item.eventType,
            event_label=item.eventLabel,
            duration_sec=item.durationSec,
            device_type=item.deviceType,
            utm_source=item.utmSource,
            utm_campaign=item.utmCampaign,
            created_at=now_utc,
        )
        for item in payload.events
    ]
    db.add_all(records)
    await db.commit()


@router.post("/client-error", status_code=status.HTTP_204_NO_CONTENT)
async def report_client_error(
    payload: ClientErrorCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> None:
    forwarded = request.headers.get("X-Forwarded-For")
    ip = forwarded.split(",")[0].strip()[:64] if forwarded else (request.client.host[:64] if request.client else None)

    db.add(
        SystemLog(
            level="ERROR",
            source="frontend",
            message=payload.message,
            details=payload.details,
            url_path=payload.urlPath,
            client_ip=ip,
        )
    )
    await db.commit()


@router.get("/report", dependencies=[Depends(verify_admin_key)])
async def get_behavior_report(
    days: int = Query(default=14, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
) -> dict:
    now_utc = datetime.now(timezone.utc)
    since = now_utc - timedelta(days=days)

    # 1. Сессии и устройства
    session_subq = (
        select(
            AnalyticsEvent.session_id,
            func.max(AnalyticsEvent.duration_sec).label("max_sec"),
            func.max(AnalyticsEvent.device_type).label("device"),
        )
        .where(AnalyticsEvent.created_at >= since)
        .group_by(AnalyticsEvent.session_id)
        .subquery()
    )
    sessions_stats = (
        await db.execute(select(func.count(session_subq.c.session_id), func.avg(session_subq.c.max_sec)))
    ).one()

    total_sessions = int(sessions_stats[0] or 0)
    avg_time_sec = round(float(sessions_stats[1] or 0), 1)

    devices = {
        row[0]: int(row[1])
        for row in (await db.execute(select(session_subq.c.device, func.count()).group_by(session_subq.c.device))).all()
        if row[0]
    }

    # 2. Качество трафика: Engaged Sessions (время >= 15с или явное событие engaged_session / целевое действие)
    engaged_sessions_count = int(
        (
            await db.execute(
                select(func.count(func.distinct(AnalyticsEvent.session_id))).where(
                    AnalyticsEvent.created_at >= since,
                    or_(
                        AnalyticsEvent.duration_sec >= 15,
                        AnalyticsEvent.event_type.in_(("engaged_session", "contact_action", "funnel_step", "trust_interaction")),
                    ),
                )
            )
        ).scalar_one()
        or 0
    )
    if engaged_sessions_count > total_sessions:
        engaged_sessions_count = total_sessions

    engaged_rate_pct = round((engaged_sessions_count / total_sessions * 100), 1) if total_sessions > 0 else 0.0
    bounce_rate_pct = round(max(0.0, 100.0 - engaged_rate_pct), 1) if total_sessions > 0 else 0.0

    # 3. Просмотр разделов и глубина скролла (50% и 90%)
    sections_viewed = {
        row[0]: int(row[1])
        for row in (
            await db.execute(
                select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
                .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "section_view")
                .group_by(AnalyticsEvent.event_label)
                .order_by(func.count(func.distinct(AnalyticsEvent.session_id)).desc())
            )
        ).all()
        if row[0]
    }

    scroll_rows = (
        await db.execute(
            select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
            .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "scroll_depth")
            .group_by(AnalyticsEvent.event_label)
        )
    ).all()
    scroll_map = {str(r[0]): int(r[1]) for r in scroll_rows if r[0]}
    scroll_50_count = scroll_map.get("50%", 0)
    scroll_90_count = scroll_map.get("90%", 0)

    # 4. Шаги воронки формы (form_view, form_start, generate_lead)
    funnel_event_rows = (
        await db.execute(
            select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
            .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "funnel_step")
            .group_by(AnalyticsEvent.event_label)
        )
    ).all()
    funnel_events = {str(r[0]): int(r[1]) for r in funnel_event_rows if r[0]}

    # 5. Прямые контакты (phone_click, messenger_click, map_or_address_click)
    contact_rows = (
        await db.execute(
            select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
            .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "contact_action")
            .group_by(AnalyticsEvent.event_label)
        )
    ).all()
    contact_map = {str(r[0]): int(r[1]) for r in contact_rows if r[0]}

    # 6. CTA-кнопки и взаимодействие с доказательствами доверия (FAQ, отзывы, РСА)
    cta_clicks = {
        str(r[0]): int(r[1])
        for r in (
            await db.execute(
                select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
                .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "cta_anchor_click")
                .group_by(AnalyticsEvent.event_label)
                .order_by(func.count(func.distinct(AnalyticsEvent.session_id)).desc())
            )
        ).all()
        if r[0]
    }

    trust_interactions = {
        str(r[0]): int(r[1])
        for r in (
            await db.execute(
                select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
                .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "trust_interaction")
                .group_by(AnalyticsEvent.event_label)
                .order_by(func.count(func.distinct(AnalyticsEvent.session_id)).desc())
            )
        ).all()
        if r[0]
    }

    action_counts = {
        row[0]: int(row[1])
        for row in (
            await db.execute(
                select(AnalyticsEvent.event_label, func.count(func.distinct(AnalyticsEvent.session_id)))
                .where(AnalyticsEvent.created_at >= since, AnalyticsEvent.event_type == "click_action")
                .group_by(AnalyticsEvent.event_label)
            )
        ).all()
        if row[0]
    }

    # 7. Записи из базы данных
    bookings_stats = (
        await db.execute(
            select(
                func.count(Booking.id).label("all_total"),
                func.sum(case((Booking.source == "online", 1), else_=0)).label("online_total"),
                func.sum(case((Booking.source != "online", 1), else_=0)).label("manual_total"),
                func.sum(case((Booking.status == "completed", 1), else_=0)).label("completed"),
                func.sum(case((Booking.status == "no_show", 1), else_=0)).label("no_show"),
                func.sum(case((Booking.status == "cancelled", 1), else_=0)).label("cancelled"),
            ).where(Booking.created_at >= since)
        )
    ).one()

    all_bookings = int(bookings_stats.all_total or 0)
    online_bookings = int(bookings_stats.online_total or 0)
    manual_bookings = int(bookings_stats.manual_total or 0)
    completed_count = int(bookings_stats.completed or 0)
    no_show_count = int(bookings_stats.no_show or 0)
    cancelled_count = int(bookings_stats.cancelled or 0)

    form_view_count = max(funnel_events.get("form_view", 0), sections_viewed.get("booking", 0))
    form_start_count = max(funnel_events.get("form_start", 0), action_counts.get("form_start", 0))
    generate_lead_count = max(online_bookings, funnel_events.get("generate_lead", 0))

    booking_funnel = [
        {"step": "1. Открыли сайт (все сессии)", "count": total_sessions},
        {"step": "2. Просмотр формы (form_view)", "count": form_view_count},
        {"step": "3. Начало заполнения (form_start)", "count": form_start_count},
        {"step": "4. Успешная отправка (generate_lead)", "count": generate_lead_count},
    ]

    heatmap_rows = (
        await db.execute(
            select(Booking.booking_time, func.count(Booking.id))
            .where(Booking.created_at >= since, Booking.status.in_(("confirmed", "completed", "no_show")))
            .group_by(Booking.booking_time)
            .order_by(Booking.booking_time.asc())
        )
    ).all()
    hourly_heatmap = [{"time": row[0], "count": int(row[1])} for row in heatmap_rows]

    traffic_sources = {
        row[0]: int(row[1])
        for row in (
            await db.execute(
                select(
                    func.coalesce(AnalyticsEvent.utm_source, "Прямой заход / Поиск"),
                    func.count(func.distinct(AnalyticsEvent.session_id)),
                )
                .where(AnalyticsEvent.created_at >= since)
                .group_by(AnalyticsEvent.utm_source)
            )
        ).all()
    }

    conversion_rate = round((generate_lead_count / total_sessions * 100), 2) if total_sessions > 0 else 0.0

    return {
        "periodDays": days,
        "overview": {
            "uniqueVisitors": total_sessions,
            "engagedSessions": engaged_sessions_count,
            "engagedRatePercent": engaged_rate_pct,
            "bounceRatePercent": bounce_rate_pct,
            "avgActiveTimeSec": avg_time_sec,
            "confirmedBookings": generate_lead_count,
            "manualBookings": manual_bookings,
            "totalBookings": all_bookings,
            "conversionPercent": conversion_rate,
            "completedVisits": completed_count,
            "noShowVisits": no_show_count,
            "cancelledVisits": cancelled_count,
        },
        "formMetrics": {
            "formView": form_view_count,
            "formStart": form_start_count,
            "generateLead": generate_lead_count,
        },
        "directContacts": {
            "phoneClick": contact_map.get("phone_click", 0) + action_counts.get("click_phone", 0),
            "messengerClick": contact_map.get("messenger_click", 0),
            "mapOrAddressClick": contact_map.get("map_or_address_click", 0) + action_counts.get("click_route", 0),
        },
        "contentEngagement": {
            "scroll50": scroll_50_count,
            "scroll90": scroll_90_count,
            "scroll50Percent": round((scroll_50_count / total_sessions * 100), 1) if total_sessions > 0 else 0.0,
            "scroll90Percent": round((scroll_90_count / total_sessions * 100), 1) if total_sessions > 0 else 0.0,
            "ctaAnchorClicks": cta_clicks,
            "trustInteractions": trust_interactions,
        },
        "bookingFunnel": booking_funnel,
        "hourlyHeatmap": hourly_heatmap,
        "devices": devices,
        "sectionsReached": sections_viewed,
        "topUserActions": action_counts,
        "trafficSources": traffic_sources,
    }