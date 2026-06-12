from __future__ import annotations
from pydantic import BaseModel

from typing import List, Optional
from datetime import datetime

class MessageBase(BaseModel):
    role: str
    content: str
    model_used: Optional[str] = None

class MessageCreate(MessageBase):
    pass

class Message(MessageBase):
    id: int
    conversation_id: str
    created_at: datetime

    model_config = {"from_attributes": True}

class ConversationBase(BaseModel):
    title: str
    selected_model: str
    project_id: Optional[str] = None

class ConversationCreate(ConversationBase):
    id: Optional[str] = None

class ConversationUpdate(BaseModel):
    title: str

class Conversation(ConversationBase):
    id: str
    created_at: datetime
    updated_at: datetime
    project_id: Optional[str] = None
    messages: List[Message] = []
    files: List[File] = []

    model_config = {"from_attributes": True}

class FileBase(BaseModel):
    filename: str
    file_type: str
    size: int

class FileCreate(FileBase):
    id: str
    conversation_id: str
    file_path: str
    status: str = "pending"

class File(FileBase):
    id: str
    conversation_id: str
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}

class ChatRequest(BaseModel):
    message: str
    models: List[str]
    conversation_id: str
    project_file_ids: Optional[List[str]] = []
    stream: bool = True
    disable_safety: Optional[bool] = False

class UserCreate(BaseModel):
    username: str
    email: str
    password: str

class UserLogin(BaseModel):
    username: str
    password: str

class User(BaseModel):
    user_id: str
    username: str
    email: Optional[str] = None
    role: str = "user"
    login_time: datetime
    ip_address: Optional[str] = None
    session_token: Optional[str] = None

    model_config = {"from_attributes": True}

class ProjectFileBase(BaseModel):
    name: str
    path: str
    is_directory: int
    size: Optional[int] = 0

class ProjectFileCreate(ProjectFileBase):
    id: str
    project_id: str
    parent_id: Optional[str] = None
    content: Optional[str] = None
    file_path: Optional[str] = None

class ProjectFile(ProjectFileBase):
    id: str
    project_id: str
    parent_id: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}

class ProjectBase(BaseModel):
    name: str
    description: Optional[str] = None

class ProjectCreate(ProjectBase):
    id: Optional[str] = None

class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None

class Project(ProjectBase):
    id: str
    created_at: datetime
    updated_at: datetime
    files: List[ProjectFile] = []
    conversations: List[Conversation] = []
    latest_conversation: Optional[Conversation] = None

    model_config = {"from_attributes": True}
