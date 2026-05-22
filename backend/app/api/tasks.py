from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.project import Project
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.task import TaskCreate, TaskRead, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])


async def _enrich_task(session: AsyncSession, task: Task) -> TaskRead:
    client_name = None
    if task.client_id:
        client = await session.get(Client, task.client_id)
        client_name = client.name if client else None
    project_name = None
    if task.project_id:
        proj = await session.get(Project, task.project_id)
        project_name = proj.name if proj else None
    return TaskRead(**task.model_dump(), client_name=client_name, project_name=project_name)


@router.get("", response_model=list[TaskRead])
async def list_tasks(
    client_id: UUID | None = None,
    project_id: UUID | None = None,
    status_filter: str | None = None,
    priority: str | None = None,
    assignee_id: UUID | None = None,
    my_tasks: bool = False,
    backlog: bool = False,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    q = select(Task).where(Task.firm_id == firm_id)
    if client_id:
        q = q.where(Task.client_id == client_id)
    if project_id:
        q = q.where(Task.project_id == project_id)
    if status_filter:
        q = q.where(Task.status == status_filter)
    if priority:
        q = q.where(Task.priority == priority)
    if assignee_id:
        q = q.where(Task.assignee_id == assignee_id)
    if my_tasks:
        q = q.where(Task.assignee_id == user.id)
    if backlog:
        from datetime import date
        q = q.where(Task.due_date < date.today(), Task.status != "done")
    q = q.order_by(Task.position.asc(), Task.due_date.asc().nulls_last())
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
    data = body.model_dump()
    # Ensure primary assignee_id is first in assignee_ids if not already present
    assignee_ids: list[str] = data.get("assignee_ids") or []
    if data.get("assignee_id") and str(data["assignee_id"]) not in assignee_ids:
        assignee_ids.insert(0, str(data["assignee_id"]))
    data["assignee_ids"] = assignee_ids

    task = Task(firm_id=firm_id, **data)
    session.add(task)
    await session.flush()

    if task.client_id:
        session.add(TimelineEntry(
            firm_id=firm_id, client_id=task.client_id,
            entry_type="task", ref_id=task.id,
            summary=f"Task created: {task.title}",
        ))

    await session.commit()
    await session.refresh(task)
    return await _enrich_task(session, task)


@router.patch("/{task_id}", response_model=TaskRead)
async def update_task(
    task_id: UUID,
    body: TaskUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    task = await session.get(Task, task_id)
    if not task or task.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Task not found")

    old_status = task.status
    update_data = body.model_dump(exclude_unset=True)

    # Keep assignee_ids in sync with assignee_id
    if "assignee_ids" in update_data:
        assignee_ids = update_data["assignee_ids"] or []
        if update_data.get("assignee_id") and str(update_data["assignee_id"]) not in assignee_ids:
            assignee_ids.insert(0, str(update_data["assignee_id"]))
        update_data["assignee_ids"] = assignee_ids

    for field, value in update_data.items():
        setattr(task, field, value)

    task.updated_at = datetime.now(timezone.utc)

    if old_status != "done" and task.status == "done" and task.client_id:
        session.add(TimelineEntry(
            firm_id=firm_id, client_id=task.client_id,
            entry_type="task", ref_id=task.id,
            summary=f"Task completed: {task.title}",
        ))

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


# ── Projects ──────────────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    description: str | None = None
    color: str = "#114b3f"
    status: str = "active"


class ProjectRead(BaseModel):
    id: UUID
    firm_id: UUID
    name: str
    description: str | None
    color: str
    status: str


@router.get("/projects", response_model=list[ProjectRead])
async def list_projects(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(select(Project).where(Project.firm_id == firm_id).order_by(Project.name))
    return [ProjectRead(**p.model_dump()) for p in result.scalars().all()]


@router.post("/projects", response_model=ProjectRead, status_code=201)
async def create_project(
    body: ProjectCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    project = Project(firm_id=firm_id, **body.model_dump())
    session.add(project)
    await session.commit()
    await session.refresh(project)
    return ProjectRead(**project.model_dump())
