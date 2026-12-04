from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import assigned_to_user, get_current_user, get_firm_id, is_staff
from app.models.client import Client
from app.models.project import Project
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.task import TaskCreate, TaskRead, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])

_MAX_TASKS = 500  # hard cap — prevents full-table reads on large firms


async def _enrich_task(session: AsyncSession, task: Task) -> TaskRead:
    client_name = None
    if task.client_id:
        client_name = await session.scalar(select(Client.name).where(Client.id == task.client_id))
    project_name = None
    if task.project_id:
        project_name = await session.scalar(select(Project.name).where(Project.id == task.project_id))
    return TaskRead(**task.model_dump(), client_name=client_name, project_name=project_name)


async def _verify_assignees_in_firm(session: AsyncSession, firm_id: UUID, ids: list) -> None:
    """Reject any assignee id that isn't a user in this firm (cross-firm assign guard)."""
    wanted = {str(i) for i in ids if i}
    if not wanted:
        return
    rows = await session.execute(
        select(User.id).where(User.firm_id == firm_id, User.id.in_([UUID(w) for w in wanted]))
    )
    found = {str(r) for r in rows.scalars().all()}
    if found != wanted:
        raise HTTPException(status_code=400, detail="Assignee is not a member of this firm")


@router.get("", response_model=list[TaskRead])
async def list_tasks(
    client_id: UUID | None = None,
    project_id: UUID | None = None,
    status_filter: str | None = None,
    priority: str | None = None,
    assignee_id: UUID | None = None,
    my_tasks: bool = False,
    backlog: bool = False,
    limit: int = 200,
    offset: int = 0,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    limit = min(limit, _MAX_TASKS)
    q = select(Task, Client.name.label("client_name"), Project.name.label("project_name")) \
        .outerjoin(Client, Task.client_id == Client.id) \
        .outerjoin(Project, Task.project_id == Project.id) \
        .where(Task.firm_id == firm_id)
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
    if my_tasks or is_staff(user):
        # Staff are documented as restricted to their assigned tasks. Enforced
        # here rather than left to the caller, so the restriction holds for a
        # direct API call and not only for the pages that opt in via my_tasks.
        q = q.where(assigned_to_user(Task, user))
    if backlog:
        from datetime import date
        q = q.where(Task.due_date < date.today(), Task.status != "done")
    q = q.order_by(Task.position.asc(), Task.due_date.asc().nulls_last()).limit(limit).offset(offset)
    result = await session.execute(q)
    return [
        TaskRead(**task.model_dump(), client_name=client_name, project_name=project_name)
        for task, client_name, project_name in result.all()
    ]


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
    await _verify_assignees_in_firm(session, firm_id, [*assignee_ids, data.get("assignee_id")])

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

    if "assignee_ids" in update_data or "assignee_id" in update_data:
        await _verify_assignees_in_firm(
            session, firm_id,
            [*(update_data.get("assignee_ids") or []), update_data.get("assignee_id")],
        )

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
