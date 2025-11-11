"use client";

import { useState, useEffect, useMemo } from 'react';
import { SidebarProvider, Sidebar, SidebarInset } from '@/components/ui/sidebar';
import { users as mockUsers } from '@/lib/data';
import type { Chat, Message, User } from '@/lib/data';
import { ChatList } from './chat/list';
import { ChatView } from './chat/view';
import { useAuth, useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, addDoc, serverTimestamp, doc } from 'firebase/firestore';
import { initiateAnonymousSignIn } from '@/firebase/non-blocking-login';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';

export function ChatApp() {
  const auth = useAuth();
  const firestore = useFirestore();
  const { user: loggedInUser, isUserLoading } = useUser();
  const [users, setUsers] = useState<User[]>(mockUsers); // Still using mock users for now
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);

  useEffect(() => {
    if (!loggedInUser && !isUserLoading) {
      initiateAnonymousSignIn(auth);
    }
  }, [loggedInUser, isUserLoading, auth]);
  
  const chatsQuery = useMemoFirebase(() => 
    loggedInUser ? query(collection(firestore, 'chats'), where('userIds', 'array-contains', loggedInUser.uid)) : null, 
  [firestore, loggedInUser]);

  const { data: chats, isLoading: chatsLoading } = useCollection<Chat>(chatsQuery);

  const messagesQuery = useMemoFirebase(() =>
    selectedChatId ? query(collection(firestore, 'chats', selectedChatId, 'messages')) : null,
  [firestore, selectedChatId]);

  const { data: messages, isLoading: messagesLoading } = useCollection<Message>(messagesQuery);
  
  useEffect(() => {
    if (!selectedChatId && chats && chats.length > 0) {
      const sortedChats = [...chats].sort((a, b) => {
        const timeA = a.lastMessageTimestamp?.toMillis() ?? 0;
        const timeB = b.lastMessageTimestamp?.toMillis() ?? 0;
        return timeB - timeA;
      });
      setSelectedChatId(sortedChats[0].id);
    }
  }, [chats, selectedChatId]);


  const handleSendMessage = (chatId: string, content: { text: string; attachment?: { type: 'image'; url: string } }) => {
    if (!loggedInUser) return;
    
    const messagesCol = collection(firestore, 'chats', chatId, 'messages');
    
    const newMessage = {
      chatId,
      senderId: loggedInUser.uid,
      text: content.text,
      timestamp: serverTimestamp(),
      attachment: content.attachment,
    };
    
    addDocumentNonBlocking(messagesCol, newMessage);
  };
  
  const loggedInUserDetails = useMemo(() => {
    if(!loggedInUser) {
        const anonymousUser: User = { id: 'anonymous', name: 'Anonymous', avatar: { id: 'anon', imageUrl: 'https://picsum.photos/seed/anonym/200/200', description: 'Anonymous User', imageHint: 'person avatar' }, online: true };
        return anonymousUser;
    }
    // In a real app, you'd fetch the user profile from Firestore.
    // For now, we find it in the mock data or create a temporary one.
    return users.find(u => u.id === loggedInUser.uid) || { id: loggedInUser.uid, name: loggedInUser.email || 'New User', avatar: { id: loggedInUser.uid, imageUrl: `https://picsum.photos/seed/${loggedInUser.uid}/200/200`, description: 'New user avatar', imageHint: 'person avatar' }, online: true };
  }, [loggedInUser, users]);


  if (isUserLoading || !loggedInUser) {
    return (
        <div className="flex h-screen items-center justify-center bg-background">
            <div className="text-center">
                <h2 className="text-2xl font-semibold text-foreground">Signing in...</h2>
                <p className="text-muted-foreground">Please wait while we get things ready.</p>
            </div>
        </div>
    );
  }

  const selectedChat = chats?.find(chat => chat.id === selectedChatId);

  return (
    <div className="w-full h-screen">
      <SidebarProvider>
        <Sidebar collapsible="icon" className="max-w-[350px]">
          {chats && (
            <ChatList
              chats={chats}
              selectedChatId={selectedChatId}
              onSelectChat={setSelectedChatId}
              loggedInUser={loggedInUserDetails}
              users={users}
            />
          )}
        </Sidebar>
        <SidebarInset className="p-0 m-0 md:m-0 md:rounded-none">
          {selectedChat && messages ? (
            <ChatView
              chat={selectedChat}
              messages={messages.sort((a,b) => a.timestamp.seconds - b.timestamp.seconds)}
              users={users}
              loggedInUser={loggedInUserDetails}
              onSendMessage={handleSendMessage}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-background">
              <div className="text-center">
                <h2 className="text-2xl font-semibold text-foreground">Welcome to ChirpChat</h2>
                <p className="text-muted-foreground">{chatsLoading ? 'Loading chats...' : 'Select a chat to start messaging'}</p>
              </div>
            </div>
          )}
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
