from sqlalchemy import Column, Integer, String, Text, TIMESTAMP
from database import engine
from sqlalchemy.orm import declarative_base


Base = declarative_base()


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(String(100), unique=True, nullable=False)
    filename = Column(String(255), nullable=False)
    uploaded_at = Column(TIMESTAMP, server_default="CURRENT_TIMESTAMP")


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(String(100), nullable=False)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    sources = Column(Text, nullable=True)
    created_at = Column(
    TIMESTAMP,
    server_default="CURRENT_TIMESTAMP"
)