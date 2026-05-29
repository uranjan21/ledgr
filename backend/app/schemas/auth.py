from pydantic import BaseModel, EmailStr, Field


class FirmRegister(BaseModel):
    firm_name: str = Field(..., min_length=1, max_length=255)
    ca_name: str = Field(..., min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    membership_no: str | None = Field(default=None, max_length=50)
    # If an invite_token is provided the new user joins the existing firm instead of creating one
    invite_token: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    firm_id: str
    role: str
    name: str
    email: str = ""
