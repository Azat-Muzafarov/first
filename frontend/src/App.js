import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Avatar, AvatarFallback } from './components/ui/avatar';
import { Badge } from './components/ui/badge';
import { Phone, Video, Send, Mic, MicOff, VideoIcon, VideoOff } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
const WS_URL = BACKEND_URL.replace('https', 'wss').replace('http', 'ws');

// Authentication Component
const AuthScreen = ({ onAuth }) => {
  const [step, setStep] = useState('phone'); // 'phone' or 'code'
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const sendCode = async () => {
    setLoading(true);
    try {
      const response = await axios.post(`${API}/auth/send-code`, { phone });
      console.log('Code sent (mock):', response.data.mock_code);
      setStep('code');
    } catch (error) {
      console.error('Send code error:', error);
    }
    setLoading(false);
  };

  const verifyCode = async () => {
    setLoading(true);
    try {
      const response = await axios.post(`${API}/auth/verify-code`, { phone, code });
      localStorage.setItem('token', response.data.access_token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      onAuth(response.data.user, response.data.access_token);
    } catch (error) {
      console.error('Verify code error:', error);
      alert('Неверный код');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-center text-2xl font-bold text-green-600">
            ConvoFly
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 'phone' ? (
            <>
              <div>
                <label className="text-sm font-medium">Номер телефона</label>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 999 123 45 67"
                  className="mt-1"
                />
              </div>
              <Button 
                onClick={sendCode} 
                disabled={!phone || loading}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                {loading ? 'Отправка...' : 'Получить код'}
              </Button>
              <p className="text-xs text-gray-500 text-center">
                Код для демо: 1234
              </p>
            </>
          ) : (
            <>
              <div>
                <label className="text-sm font-medium">Код подтверждения</label>
                <Input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="1234"
                  className="mt-1"
                  maxLength={4}
                />
              </div>
              <Button 
                onClick={verifyCode} 
                disabled={!code || loading}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                {loading ? 'Проверка...' : 'Войти'}
              </Button>
              <Button 
                variant="outline" 
                onClick={() => setStep('phone')}
                className="w-full"
              >
                Назад
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// Chat List Component
const ChatList = ({ chats, onSelectChat, currentUser }) => {
  return (
    <div className="h-full">
      <div className="p-4 border-b">
        <h2 className="font-semibold text-lg">Чаты</h2>
      </div>
      <div className="overflow-y-auto">
        {chats.length === 0 ? (
          <div className="p-4 text-center text-gray-500">
            Нет чатов
          </div>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => onSelectChat(chat)}
              className="p-4 border-b hover:bg-gray-50 cursor-pointer flex items-center space-x-3"
            >
              <Avatar>
                <AvatarFallback>
                  {chat.other_user?.name?.charAt(0).toUpperCase() || 'U'}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">
                  {chat.other_user?.name || 'Пользователь'}
                </p>
                <p className="text-sm text-gray-500 truncate">
                  {chat.last_message || 'Новый чат'}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// Chat Window Component
const ChatWindow = ({ chat, messages, onSendMessage, onStartCall, currentUser }) => {
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = () => {
    if (newMessage.trim()) {
      onSendMessage(newMessage);
      setNewMessage('');
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Chat Header */}
      <div className="p-4 border-b flex items-center justify-between bg-green-50">
        <div className="flex items-center space-x-3">
          <Avatar>
            <AvatarFallback>
              {chat.other_user?.name?.charAt(0).toUpperCase() || 'U'}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium">{chat.other_user?.name || 'Пользователь'}</p>
            <p className="text-sm text-gray-500">{chat.other_user?.phone}</p>
          </div>
        </div>
        <div className="flex space-x-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => onStartCall('audio')}
            className="p-2"
          >
            <Phone className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onStartCall('video')}
            className="p-2"
          >
            <Video className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.sender_id === currentUser.id ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                message.sender_id === currentUser.id
                  ? 'bg-green-500 text-white'
                  : 'bg-gray-200 text-gray-800'
              }`}
            >
              <p>{message.content}</p>
              <p className={`text-xs mt-1 ${
                message.sender_id === currentUser.id ? 'text-green-100' : 'text-gray-500'
              }`}>
                {new Date(message.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input */}
      <div className="p-4 border-t flex space-x-2">
        <Input
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Введите сообщение..."
          className="flex-1"
        />
        <Button onClick={sendMessage} className="bg-green-600 hover:bg-green-700">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

// Video Call Component
const VideoCall = ({ isIncoming, callerName, onAccept, onDecline, onEndCall, isActive }) => {
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);

  useEffect(() => {
    if (isActive) {
      startCall();
    }
    return () => {
      endCall();
    };
  }, [isActive]);

  const startCall = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Setup WebRTC peer connection
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });
      peerConnectionRef.current = pc;

      // Add local stream to peer connection
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });

      // Handle remote stream
      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };
    } catch (error) {
      console.error('Error starting call:', error);
    }
  };

  const endCall = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    onEndCall();
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
      }
    }
  };

  if (isIncoming && !isActive) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
        <Card className="p-6 text-center">
          <div className="mb-4">
            <Avatar className="h-20 w-20 mx-auto mb-4">
              <AvatarFallback className="text-2xl">
                {callerName?.charAt(0).toUpperCase() || 'U'}
              </AvatarFallback>
            </Avatar>
            <h3 className="text-xl font-semibold">Входящий звонок</h3>
            <p className="text-gray-600">{callerName}</p>
          </div>
          <div className="flex justify-center space-x-4">
            <Button
              onClick={onDecline}
              variant="destructive"
              className="rounded-full p-4"
            >
              <Phone className="h-6 w-6" />
            </Button>
            <Button
              onClick={onAccept}
              className="bg-green-600 hover:bg-green-700 rounded-full p-4"
            >
              <Phone className="h-6 w-6" />
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (isActive) {
    return (
      <div className="fixed inset-0 bg-black z-50">
        <div className="h-full relative">
          {/* Remote Video */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          
          {/* Local Video */}
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="absolute top-4 right-4 w-32 h-24 object-cover rounded-lg border-2 border-white"
          />

          {/* Controls */}
          <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 flex space-x-4">
            <Button
              onClick={toggleMute}
              variant={isMuted ? "destructive" : "secondary"}
              className="rounded-full p-4"
            >
              {isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            </Button>
            <Button
              onClick={toggleVideo}
              variant={isVideoOff ? "destructive" : "secondary"}
              className="rounded-full p-4"
            >
              {isVideoOff ? <VideoOff className="h-6 w-6" /> : <VideoIcon className="h-6 w-6" />}
            </Button>
            <Button
              onClick={endCall}
              variant="destructive"
              className="rounded-full p-4"
            >
              <Phone className="h-6 w-6" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

// New Chat Component
const NewChat = ({ onCreateChat }) => {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const createChat = async () => {
    if (!phone) return;
    
    setLoading(true);
    try {
      // First search for user
      const searchResponse = await axios.get(`${API}/users/search?phone=${phone}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      
      if (searchResponse.data.length === 0) {
        alert('Пользователь не найден');
        setLoading(false);
        return;
      }

      const targetUser = searchResponse.data[0];
      
      // Create chat
      const chatResponse = await axios.post(`${API}/chats?target_user_id=${targetUser.id}`, {}, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      
      onCreateChat();
      setPhone('');
    } catch (error) {
      console.error('Create chat error:', error);
      alert('Ошибка создания чата');
    }
    setLoading(false);
  };

  return (
    <Card className="m-4">
      <CardContent className="p-4">
        <h3 className="font-semibold mb-3">Новый чат</h3>
        <div className="flex space-x-2">
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Номер телефона"
            className="flex-1"
          />
          <Button 
            onClick={createChat} 
            disabled={!phone || loading}
            className="bg-green-600 hover:bg-green-700"
          >
            {loading ? 'Поиск...' : 'Найти'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

// Main App Component
export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [chats, setChats] = useState([]);
  const [currentChat, setCurrentChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [ws, setWs] = useState(null);
  const [activeTab, setActiveTab] = useState('chats');
  
  // Call states
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);

  useEffect(() => {
    // Check for stored auth
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    
    if (storedToken && storedUser) {
      setToken(storedToken);
      setUser(JSON.parse(storedUser));
    }
  }, []);

  useEffect(() => {
    if (user && token) {
      loadChats();
      connectWebSocket();
    }
  }, [user, token]);

  const connectWebSocket = () => {
    const websocket = new WebSocket(`${WS_URL}/ws/${user.id}`);
    
    websocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === 'new_message') {
        if (currentChat && data.chat_id === currentChat.id) {
          setMessages(prev => [...prev, data.message]);
        }
        loadChats(); // Refresh chat list
      } else if (data.type === 'incoming_call') {
        setIncomingCall(data);
      } else if (data.type === 'webrtc_signal') {
        // Handle WebRTC signaling
        console.log('WebRTC signal received:', data);
      }
    };
    
    setWs(websocket);
    
    return () => websocket.close();
  };

  const loadChats = async () => {
    try {
      const response = await axios.get(`${API}/chats`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setChats(response.data);
    } catch (error) {
      console.error('Load chats error:', error);
    }
  };

  const loadMessages = async (chatId) => {
    try {
      const response = await axios.get(`${API}/chats/${chatId}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessages(response.data);
    } catch (error) {
      console.error('Load messages error:', error);
    }
  };

  const sendMessage = async (content) => {
    try {
      const response = await axios.post(`${API}/messages`, {
        chat_id: currentChat.id,
        content,
        message_type: 'text'
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setMessages(prev => [...prev, response.data]);
    } catch (error) {
      console.error('Send message error:', error);
    }
  };

  const startCall = async (callType) => {
    if (!currentChat) return;
    
    try {
      await axios.post(`${API}/calls/initiate`, {
        target_user_id: currentChat.other_user.id,
        call_type: callType
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setActiveCall({ type: callType, target: currentChat.other_user });
    } catch (error) {
      console.error('Start call error:', error);
    }
  };

  const handleAuth = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
  };

  const handleSelectChat = (chat) => {
    setCurrentChat(chat);
    loadMessages(chat.id);
    setActiveTab('chat');
  };

  const handleAcceptCall = () => {
    setActiveCall({ 
      type: incomingCall.call_type, 
      target: { name: 'Caller' } // Would get actual caller info
    });
    setIncomingCall(null);
  };

  const handleDeclineCall = () => {
    setIncomingCall(null);
  };

  const handleEndCall = () => {
    setActiveCall(null);
  };

  if (!user) {
    return <AuthScreen onAuth={handleAuth} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto h-screen flex">
        {/* Sidebar */}
        <div className="w-80 bg-white border-r flex flex-col">
          <div className="p-4 border-b bg-green-600 text-white">
            <h1 className="text-xl font-bold">ConvoFly</h1>
            <p className="text-sm opacity-90">{user.name}</p>
          </div>
          
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            <TabsList className="grid w-full grid-cols-2 m-2">
              <TabsTrigger value="chats">Чаты</TabsTrigger>
              <TabsTrigger value="new">Новый</TabsTrigger>
            </TabsList>
            
            <TabsContent value="chats" className="flex-1 m-0">
              <ChatList 
                chats={chats}
                onSelectChat={handleSelectChat}
                currentUser={user}
              />
            </TabsContent>
            
            <TabsContent value="new" className="flex-1 m-0">
              <NewChat onCreateChat={loadChats} />
            </TabsContent>
          </Tabs>
        </div>

        {/* Main Content */}
        <div className="flex-1 bg-white">
          {currentChat ? (
            <ChatWindow
              chat={currentChat}
              messages={messages}
              onSendMessage={sendMessage}
              onStartCall={startCall}
              currentUser={user}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-gray-500">
              <div className="text-center">
                <h2 className="text-2xl font-semibold mb-2">Добро пожаловать в ConvoFly</h2>
                <p>Выберите чат для начала общения</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Call Components */}
      <VideoCall
        isIncoming={!!incomingCall}
        callerName={incomingCall?.caller_name}
        onAccept={handleAcceptCall}
        onDecline={handleDeclineCall}
        onEndCall={handleEndCall}
        isActive={!!activeCall}
      />
    </div>
  );
}