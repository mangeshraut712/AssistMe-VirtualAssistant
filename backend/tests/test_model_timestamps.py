"""Exercise UTC persistence through the same datetime columns as the application."""

import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.models import Base, Conversation, Message, User


def test_created_at_round_trips_utc() -> None:
    """Defaults, offset-aware writes and legacy naive UTC values reload as UTC."""
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    supplied = datetime(2026, 1, 1, 5, 30, tzinfo=timezone(timedelta(hours=5, minutes=30)))
    legacy = datetime(2026, 1, 1)
    expected = datetime(2026, 1, 1, tzinfo=timezone.utc)
    with Session(engine) as session:
        user = User(
            username="tester", email="user@example.test", hashed_password=secrets.token_hex(16)
        )
        conversation = Conversation(user=user, title="test", created_at=supplied)
        message = Message(conversation=conversation, role="user", content="ok", created_at=legacy)
        session.add(message)
        session.commit()
        assert user.created_at.tzinfo == timezone.utc
        assert conversation.created_at == expected
        assert message.created_at == expected
