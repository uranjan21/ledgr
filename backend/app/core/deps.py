from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.security import decode_access_token
from app.models.user import User

bearer_scheme = HTTPBearer()

# Role hierarchy: owner > maintainer > staff
ROLE_WEIGHTS = {"owner": 3, "maintainer": 2, "staff": 1}


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    session: AsyncSession = Depends(get_session),
) -> User:
    payload = decode_access_token(credentials.credentials)
    if payload is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    user_id = payload.get("sub")
    if user_id is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    try:
        subject = UUID(str(user_id))
    except (ValueError, AttributeError, TypeError):
        # A token we signed but whose `sub` is not a UUID (an old token format,
        # a hand-crafted one). Without this it raised ValueError out of the
        # dependency and surfaced as a 500 rather than "your token is invalid".
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    result = await session.execute(select(User).where(User.id == subject))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


async def get_firm_id(user: User = Depends(get_current_user)) -> UUID:
    return user.firm_id


async def require_owner(user: User = Depends(get_current_user)) -> User:
    """Only firm owner/CA admin can perform this action."""
    if user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner role required")
    return user


async def require_maintainer_plus(user: User = Depends(get_current_user)) -> User:
    """Owner or Maintainer can perform this action."""
    if ROLE_WEIGHTS.get(user.role, 0) < ROLE_WEIGHTS["maintainer"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Maintainer or Owner role required")
    return user


def assigned_to_user(task_model, user: User):
    """SQL predicate for "this task is mine".

    Tasks carry a primary `assignee_id` plus a JSON `assignee_ids` list, so
    matching on the primary column alone would hide work from a secondary
    assignee. The JSON column is cast to text and matched on the user's UUID,
    which is portable across SQLite (TEXT) and PostgreSQL (JSONB::text) and
    cannot collide — a UUID is not a substring of another UUID.
    """
    from sqlalchemy import String, cast, or_

    return or_(
        task_model.assignee_id == user.id,
        cast(task_model.assignee_ids, String).contains(str(user.id)),
    )


def is_staff(user: User) -> bool:
    """Staff are the one role the docs restrict to their own assigned work."""
    return ROLE_WEIGHTS.get(user.role, 0) < ROLE_WEIGHTS["maintainer"]
