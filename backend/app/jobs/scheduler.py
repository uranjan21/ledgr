from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlmodel import select

from app.core.database import async_session
from app.models.firm import Firm
from app.services.deadline_engine import refresh_all_statuses, generate_deadlines_for_client
from app.models.client import Client

scheduler = AsyncIOScheduler()


async def nightly_refresh():
    async with async_session() as session:
        result = await session.execute(select(Firm))
        firms = result.scalars().all()
        for firm in firms:
            await refresh_all_statuses(firm.id, session)
            clients_result = await session.execute(
                select(Client).where(Client.firm_id == firm.id, Client.is_archived == False, Client.deleted_at == None)
            )
            for client in clients_result.scalars().all():
                await generate_deadlines_for_client(client.id, firm.id, session)


def start_scheduler():
    scheduler.add_job(nightly_refresh, "cron", hour=0, minute=30, id="nightly_refresh", replace_existing=True)
    scheduler.start()


def stop_scheduler():
    scheduler.shutdown(wait=False)
