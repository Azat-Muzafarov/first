from fastapi import FastAPI, APIRouter, WebSocket, WebSocketDisconnect, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import json
import uuid
import re
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from datetime import datetime, timezone
import jwt
from passlib.context import CryptContext

# Custom JSON encoder for datetime objects
class DateTimeEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, datetime):
            return obj.isoformat()
        return super().default(obj)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
SECRET_KEY = "whatsapp_clone_secret_key_change_in_production"
ALGORITHM = "HS256"
security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.active_connections[user_id] = websocket

    def disconnect(self, user_id: str):
        if user_id in self.active_connections:
            del self.active_connections[user_id]

    async def send_personal_message(self, message: str, user_id: str):
        if user_id in self.active_connections:
            try:
                await self.active_connections[user_id].send_text(message)
            except:
                self.disconnect(user_id)

    async def broadcast(self, message: str):
        for connection in self.active_connections.values():
            try:
                await connection.send_text(message)
            except:
                pass

manager = ConnectionManager()

# Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    phone: str
    name: str
    is_verified: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserCreate(BaseModel):
    phone: str
    name: str

class PhoneAuth(BaseModel):
    phone: str

class VerifyCode(BaseModel):
    phone: str
    code: str

class Chat(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    participants: List[str]  # user IDs
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_message: Optional[str] = None
    last_message_time: Optional[datetime] = None

class Message(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    chat_id: str
    sender_id: str
    content: str
    message_type: str = "text"  # text, call
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    delivered: bool = False
    read: bool = False

class MessageCreate(BaseModel):
    chat_id: str
    content: str
    message_type: str = "text"

class CallInitiate(BaseModel):
    target_user_id: str
    call_type: str  # video, audio

# Helper functions
def create_access_token(data: dict):
    return jwt.encode(data, SECRET_KEY, algorithm=ALGORITHM)

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_id
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

# Auth endpoints
@api_router.post("/auth/send-code")
async def send_code(phone_auth: PhoneAuth):
    # Mock SMS sending - always return success
    # In real app, would integrate with SMS service
    return {"message": "Code sent successfully", "mock_code": "1234"}

@api_router.post("/auth/verify-code")
async def verify_code(verify: VerifyCode):
    # Mock verification - accept any code for demo
    if verify.code != "1234":
        raise HTTPException(status_code=400, detail="Invalid code")
    
    # Check if user exists
    existing_user = await db.users.find_one({"phone": verify.phone})
    
    if existing_user:
        user = User(**existing_user)
    else:
        # Create new user with phone as name initially
        user_data = User(phone=verify.phone, name=verify.phone, is_verified=True)
        await db.users.insert_one(user_data.dict())
        user = user_data
    
    # Create access token
    access_token = create_access_token(data={"sub": user.id})
    
    return {"access_token": access_token, "user": user.dict()}

@api_router.get("/auth/me")
async def get_current_user(user_id: str = Depends(verify_token)):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return User(**user)

# User endpoints
@api_router.get("/users/search")
async def search_users(phone: str, user_id: str = Depends(verify_token)):
    # Escape special regex characters in phone number
    escaped_phone = re.escape(phone)
    users = await db.users.find({"phone": {"$regex": escaped_phone}, "id": {"$ne": user_id}}).to_list(10)
    return [User(**user) for user in users]

# Chat endpoints
@api_router.get("/chats")
async def get_chats(user_id: str = Depends(verify_token)):
    chats = await db.chats.find({"participants": user_id}).to_list(100)
    
    # Get other participants info for each chat
    result = []
    for chat in chats:
        other_user_id = [p for p in chat["participants"] if p != user_id][0]
        other_user = await db.users.find_one({"id": other_user_id})
        if other_user:
            chat["other_user"] = User(**other_user).dict()
            result.append(chat)
    
    return result

@api_router.post("/chats")
async def create_chat(target_user_id: str, user_id: str = Depends(verify_token)):
    # Check if chat already exists
    existing_chat = await db.chats.find_one({
        "participants": {"$all": [user_id, target_user_id]}
    })
    
    if existing_chat:
        return Chat(**existing_chat)
    
    # Create new chat
    chat = Chat(participants=[user_id, target_user_id])
    await db.chats.insert_one(chat.dict())
    return chat

@api_router.get("/chats/{chat_id}/messages")
async def get_messages(chat_id: str, user_id: str = Depends(verify_token)):
    # Verify user is participant in chat
    chat = await db.chats.find_one({"id": chat_id, "participants": user_id})
    if not chat:
        raise HTTPException(status_code=403, detail="Access denied")
    
    messages = await db.messages.find({"chat_id": chat_id}).sort("timestamp", 1).to_list(1000)
    return [Message(**msg) for msg in messages]

@api_router.post("/messages")
async def send_message(message_data: MessageCreate, user_id: str = Depends(verify_token)):
    # Verify user is participant in chat
    chat = await db.chats.find_one({"id": message_data.chat_id, "participants": user_id})
    if not chat:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Create message
    message = Message(
        chat_id=message_data.chat_id,
        sender_id=user_id,
        content=message_data.content,
        message_type=message_data.message_type,
        delivered=True
    )
    
    await db.messages.insert_one(message.dict())
    
    # Update chat's last message
    await db.chats.update_one(
        {"id": message_data.chat_id},
        {
            "$set": {
                "last_message": message_data.content,
                "last_message_time": message.timestamp
            }
        }
    )
    
    # Send to other participant via WebSocket
    other_user_id = [p for p in chat["participants"] if p != user_id][0]
    await manager.send_personal_message(
        json.dumps({
            "type": "new_message",
            "message": message.dict(),
            "chat_id": message_data.chat_id
        }, cls=DateTimeEncoder),
        other_user_id
    )
    
    return message

# Call endpoints
@api_router.post("/calls/initiate")
async def initiate_call(call_data: CallInitiate, user_id: str = Depends(verify_token)):
    # Send call notification to target user
    await manager.send_personal_message(
        json.dumps({
            "type": "incoming_call",
            "caller_id": user_id,
            "call_type": call_data.call_type,
            "call_id": str(uuid.uuid4())
        }),
        call_data.target_user_id
    )
    
    return {"message": "Call initiated"}

# WebSocket endpoint
@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    await manager.connect(websocket, user_id)
    try:
        while True:
            data = await websocket.receive_text()
            # Handle different message types
            try:
                message_data = json.loads(data)
                if message_data.get("type") == "webrtc_signal":
                    # Forward WebRTC signaling to target user
                    target_user_id = message_data.get("target_user_id")
                    if target_user_id:
                        await manager.send_personal_message(
                            json.dumps({
                                "type": "webrtc_signal",
                                "signal": message_data.get("signal"),
                                "from_user_id": user_id
                            }),
                            target_user_id
                        )
            except json.JSONDecodeError:
                pass
    except WebSocketDisconnect:
        manager.disconnect(user_id)

# Include router
app.include_router(api_router)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()