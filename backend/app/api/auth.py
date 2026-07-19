from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.config import settings
from app.core.database import get_session
from app.core.deps import get_current_user
from app.core.rate_limit import RateLimiter, rate_limit_dep
from app.core.security import create_access_token, hash_password, verify_password
from app.models.firm import Firm
from app.models.user import User
from app.schemas.auth import FirmRegister, LoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])

# Per-IP rate limiter for credential-bearing endpoints.
_auth_limiter = RateLimiter(max_calls=settings.AUTH_RATE_LIMIT_PER_MIN, period_seconds=60)
_auth_rate_limit = Depends(rate_limit_dep(_auth_limiter))

# Verified against on unknown emails so login costs the same bcrypt work whether
# or not the address exists (see login()). Computed once at import.
_DUMMY_PASSWORD_HASH = hash_password("ledgr-login-timing-equalizer")


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[_auth_rate_limit],
)
async def register_firm(body: FirmRegister, session: AsyncSession = Depends(get_session)):
    # Check email uniqueness
    existing = await session.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    firm = Firm(name=body.firm_name, ca_name=body.ca_name, membership_no=body.membership_no)
    session.add(firm)
    await session.flush()

    user = User(
        firm_id=firm.id,
        name=body.ca_name,
        email=body.email,
        role="owner",
        password_hash=hash_password(body.password),
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)

    token = create_access_token({"sub": str(user.id), "firm_id": str(firm.id), "role": user.role})
    return TokenResponse(
        access_token=token, user_id=str(user.id), firm_id=str(firm.id),
        role=user.role, name=user.name, email=user.email,
    )


@router.post("/login", response_model=TokenResponse, dependencies=[_auth_rate_limit])
async def login(body: LoginRequest, session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    # Always run a bcrypt verify, even for unknown emails, so response time
    # doesn't reveal whether an address is registered.
    if user is None:
        verify_password(body.password, _DUMMY_PASSWORD_HASH)
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": str(user.id), "firm_id": str(user.firm_id), "role": user.role})
    return TokenResponse(
        access_token=token, user_id=str(user.id), firm_id=str(user.firm_id),
        role=user.role, name=user.name, email=user.email,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    """Issue a fresh token for an already-authenticated caller (sliding session).

    Deliberately not a refresh-token scheme: there is no separate long-lived
    credential to store or revoke. A still-valid access token buys another
    JWT_EXPIRE_MINUTES, so active users stay signed in while an abandoned
    token still dies on schedule. Role/firm are re-read from the DB, so a
    role change takes effect on the next refresh rather than lingering in an
    old token's claims.
    """
    token = create_access_token(
        {"sub": str(user.id), "firm_id": str(user.firm_id), "role": user.role}
    )
    return TokenResponse(
        access_token=token, user_id=str(user.id), firm_id=str(user.firm_id),
        role=user.role, name=user.name, email=user.email,
    )


@router.get("/me")
async def get_me(
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    firm = await session.get(Firm, user.firm_id)
    return {
        "user_id": str(user.id),
        "firm_id": str(user.firm_id),
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "avatar_url": user.avatar_url,
        "firm_name": firm.name if firm else None,
    }
