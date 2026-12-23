import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .db import SessionLocal
from .models import User


router = APIRouter(prefix="/auth", tags=["authentication"])

SESSION_ISSUER = "twiggy-commerce"
SESSION_AUDIENCE = "twiggy-genie"
SESSION_TTL = 60 * 60 * 12


def required_secret(name: str) -> bytes:
    value = os.getenv(name, "")
    if len(value.encode()) < 32:
        raise RuntimeError(
            f"{name} must be configured with at least 32 characters."
        )
    return value.encode()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def encode_part(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def decode_part(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=32,
        maxmem=64 * 1024 * 1024,
    )
    return f"scrypt${encode_part(salt)}${encode_part(derived)}"

def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, salt_text, hash_text = stored.split("$")
        if algorithm != "scrypt":
            return False

        salt = decode_part(salt_text)
        expected = decode_part(hash_text)

        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=2**14,
            r=8,
            p=1,
            dklen=len(expected),
            maxmem=64 * 1024 * 1024,
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_session_token(user_id: str) -> str:
    now = int(time.time())

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user_id,
        "iss": SESSION_ISSUER,
        "aud": SESSION_AUDIENCE,
        "iat": now,
        "exp": now + SESSION_TTL,
        "jti": str(uuid4()),
    }

    signing_input = (
        encode_part(json.dumps(header, separators=(",", ":")).encode())
        + "."
        + encode_part(json.dumps(payload, separators=(",", ":")).encode())
    )

    signature = hmac.new(
        required_secret("SESSION_SECRET"),
        signing_input.encode(),
        hashlib.sha256,
    ).digest()

    return signing_input + "." + encode_part(signature)


def verify_session_token(token: str) -> dict:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError()

        signing_input = parts[0] + "." + parts[1]
        supplied = decode_part(parts[2])

        expected = hmac.new(
            required_secret("SESSION_SECRET"),
            signing_input.encode(),
            hashlib.sha256,
        ).digest()

        if not hmac.compare_digest(supplied, expected):
            raise ValueError()

        header = json.loads(decode_part(parts[0]))
        payload = json.loads(decode_part(parts[1]))

        now = int(time.time())

        if header.get("alg") != "HS256":
            raise ValueError()
        if payload.get("iss") != SESSION_ISSUER:
            raise ValueError()
        if payload.get("aud") != SESSION_AUDIENCE:
            raise ValueError()
        if not isinstance(payload.get("sub"), str):
            raise ValueError()
        if not isinstance(payload.get("exp"), int) or payload["exp"] <= now:
            raise ValueError()
        if not isinstance(payload.get("iat"), int) or payload["iat"] > now + 60:
            raise ValueError()

        return payload

    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")


def sign_internal_user(user_id: str) -> str:
    return hmac.new(
        required_secret("INTERNAL_AUTH_SECRET"),
        user_id.encode(),
        hashlib.sha256,
    ).hexdigest()


def verify_internal_user(user_id: str, signature: str) -> str:
    if not user_id or len(user_id) > 100:
        raise HTTPException(status_code=401, detail="Invalid identity.")

    expected = sign_internal_user(user_id)

    if not hmac.compare_digest(signature or "", expected):
        raise HTTPException(status_code=401, detail="Untrusted service identity.")

    return user_id


class RegisterInput(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=10, max_length=128)


class LoginInput(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)


def clean_email(value: str) -> str:
    email = value.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    return email


@router.post("/register")
def register(data: RegisterInput, db: Session = Depends(get_db)):
    email = clean_email(data.email)

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists."
        )

    user = User(
        email=email,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "user": {"id": user.id, "email": user.email},
        "token": create_session_token(user.id),
        "expires_in": SESSION_TTL,
    }


@router.post("/login")
def login(data: LoginInput, db: Session = Depends(get_db)):
    email = clean_email(data.email)
    user = db.query(User).filter(User.email == email).first()

    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled.")

    return {
        "user": {"id": user.id, "email": user.email},
        "token": create_session_token(user.id),
        "expires_in": SESSION_TTL,
    }


@router.get("/session")
def session_info(
    x_twiggy_user: str = Header(default=""),
    x_twiggy_signature: str = Header(default=""),
    db: Session = Depends(get_db),
):
    user_id = verify_internal_user(x_twiggy_user, x_twiggy_signature)
    user = db.query(User).filter(User.id == user_id).first()

    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Account is unavailable.")

    return {"user": {"id": user.id, "email": user.email}}


