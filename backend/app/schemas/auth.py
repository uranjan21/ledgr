from pydantic import BaseModel, EmailStr


class FirmRegister(BaseModel):
    firm_name: str
    ca_name: str
    email: EmailStr
    password: str
    membership_no: str | None = None
    # If an invite_token is provided the new user joins the existing firm instead of creating one
    invite_token: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    firm_id: str
    role: str
    name: str
    email: str = ""
