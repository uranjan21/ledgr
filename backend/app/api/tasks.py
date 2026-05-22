from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.task import TaskCreate, TaskRead, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])


async def _enrich_task(session: AsyncSession, task: Task) -> TaskRead:
    client_name = None
    if task.client_id:
        client = await session.get(Client, task.client_id)
        if client:
            client_name = client.name
    return TaskRead(**task.model_dump(), client_name=client_name)


@router.get("", response_model=list[TaskRead])
async def list_tasks(
    client_id: UUID | None = None,
    status_filter: str | None = None,
    priority: str | None = None,
    assignee_id: UUID | None = None,
    backlog: bool = False,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Task).where(Task.firm_id == firm_id)
    if client_id:
        q = q.where(Task.client_id == client_id)
    if status_filter:
        q = q.where(Task.status == status_filter)
    if priority:
        q = q.where(Task.priority == priority)
    if assignee_id:
        q = q.where(Task.assignee_id == assignee_id)
    if backlog:
        from datetime import date as d
        q = q.where(Task.due_date < d.today(), Task.status != "done")

    q = q.order_by(Task.due_date.asc().nulls_last(), Task.priority.desc())
    result = await session.execute(q)
    tasks = result.scalars().all()
    return [await _enrich_task(session, t) for t in tasks]


@router.post("", response_model=TaskRead, status_code=201)
async def create_task(
    body: TaskCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    task = Task(firm_id=firm_id, **body.model_dump())
    session.add(task)
    await session.flush()

    if task.client_id:
        timeline = TimelineEntry(
            firm_id=firm_id,
            client_id=task.client_id,
            entry_type="task",
            ref_id=task.id,
            summary=f"Task created: {task.title}",
        )
        session.add(timeline)

    await session.commit()
    await session.refresh(task)
    return await _enrich_task(session, task)


@router.patch("/{task_id}", response_model=TaskRead)
async def update_task(
    task_id: UUID,
    body: TaskUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    task = await session.get(Task, task_id)
    if not task or task.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Task not found")

    old_status = task.status
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(task, field, value)

    if old_status != "done" and task.status == "done" and task.client_id:
        timeline = TimelineEntry(
            firm_id=firm_id,
            client_id=task.client_id,
            entry_type="task",
            ref_id=task.id,
            summary=f"Task completed: {task.title}",
        )
        session.add(timeline)

    session.add(task)
    await session.commit()
    await session.refresh(task)
    return await _enrich_task(session, task)


@router.delete("/{task_id}", status_code=204)
async def delete_task(
    task_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    task = await session.get(Task, task_id)
    if not task or task.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Task not found")
    await session.delete(task)
    await session.commit()
