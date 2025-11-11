"use client";

import { useState } from 'react';
import { SidebarProvider, Sidebar, SidebarInset } from '@/components/ui/sidebar';
import { chats as mockChats, messages as mockMessages, loggedInUser, users } from '@/lib/data';
import type { Chat, Message } from '@/lib/data';
import { ChatList } from './chat/list';
import { ChatView } from './chat/view';

export function ChatApp() {
  const [chats, setChats] = useState<Chat[]>(mockChats);
  const [messages, setMessages] = useState<Message[]>(mockMessages);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(chats[0]?.id ?? null);

  const handleSendMessage = (chatId: string, content: { text: string; attachment?: { type: 'image'; url: string } }) => {
    const newMessage: Message = {
      id: `msg${Date.now()}`,
      chatId,
      senderId: loggedInUser.id,
      text: content.text,
      timestamp: new Date(),
      attachment: content.attachment,
    };
    
    setMessages(prev => [...prev, newMessage]);

    // Simulate a reply
    const currentChat = chats.find(c => c.id === chatId);
    if (currentChat && currentChat.type === 'direct' && !content.attachment) {
        const otherUserId = currentChat.participants.find(p => p !== loggedInUser.id);
        if (otherUserId) {
            setTimeout(() => {
                const replyMessage: Message = {
                    id: `msg${Date.now() + 1}`,
                    chatId,
                    senderId: otherUserId,
                    text: "That's interesting!",
                    timestamp: new Date(),
                };
                setMessages(prev => [...prev, replyMessage]);
            }, 1500);
        }
    }
  };

  const selectedChat = chats.find(chat => chat.id === selectedChatId);

  return (
    <div className="w-full h-screen">
      <SidebarProvider>
        <Sidebar collapsible="icon" className="max-w-[350px]">
          <ChatList
            chats={chats}
            selectedChatId={selectedChatId}
            onSelectChat={setSelectedChatId}
            loggedInUser={loggedInUser}
            users={users}
          />
        </Sidebar>
        <SidebarInset className="p-0 m-0 md:m-0 md:rounded-none">
          {selectedChat ? (
            <ChatView
              chat={selectedChat}
              messages={messages.filter(m => m.chatId === selectedChat.id)}
              users={users}
              loggedInUser={loggedInUser}
              onSendMessage={handleSendMessage}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-background">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-foreground">Welcome to ChirpChat</h2>
                <p className="text-muted-foreground">Select a chat to start messaging</p>
              </div>
            </div>
          )}
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
