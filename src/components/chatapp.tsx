
"use client";

import { useState, useEffect, useMemo, useCallback } from 'react';
import { SidebarProvider, Sidebar, SidebarInset, SidebarTrigger, SidebarHeader, SidebarFooter, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { users as mockUsers } from '@/lib/data';
import type { Chat, Message, User, FirestoreUser, Call } from '@/lib/data';
import { ChatList } from './chat/list';
import { ChatView } from './chat/view';
import { useAuth, useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, addDoc, serverTimestamp, getDocs, updateDoc, doc, Timestamp, onDisconnect, setDoc, onSnapshot, getDoc, deleteDoc, increment } from 'firebase/firestore';
import { addDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { signOut } from 'firebase/auth';
import { AddContactDialog } from './chat/add-contact-dialog';
import { useToast } from '@/hooks/use-toast';
import { Settings, SettingsDialog } from './settings';
import { Settings as SettingsIcon, PhoneIncoming } from 'lucide-react';
import { UserAvatar } from './chat/user-avatar';
import { CreateGroupDialog } from './chat/create-group-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './ui/alert-dialog';
import { useRouter } from 'next/navigation';


export function ChatApp() {
  const auth = useAuth();
  const firestore = useFirestore();
  const { user: authUser, isUserLoading } = useUser();
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedChatId, _setSelectedChatId] = useState<string | null>(null);
  const [isAddContactOpen, setAddContactOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [isCreateGroupOpen, setCreateGroupOpen] = useState(false);
  const [incomingCall, setIncomingCall] = useState<any | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  const usersQuery = useMemoFirebase(() => collection(firestore, 'users'), [firestore]);
  const { data: firestoreUsers } = useCollection<FirestoreUser>(usersQuery);
  
  const incomingCallsQuery = useMemoFirebase(() => 
    authUser?.uid ? query(
        collection(firestore, 'calls'),
        where('calleeId', '==', authUser.uid),
        where('answer', '==', null)
    ) : null
  , [firestore, authUser?.uid]);

  const { data: incomingCallsData } = useCollection<Call>(incomingCallsQuery);
  
  useEffect(() => {
    const handleIncomingCall = async () => {
      if (!incomingCallsData || incomingCallsData.length === 0) {
        setIncomingCall(null);
        return;
      }
      
      const call = incomingCallsData[0]; // Process the first incoming call
      if (!call || call.id === incomingCall?.id) return;

      const callerDoc = await getDoc(doc(firestore, 'users', call.callerId));
      if (callerDoc.exists()) {
        const callerData = callerDoc.data() as FirestoreUser;
        const caller: User = {
          id: callerData.id,
          name: callerData.name,
          email: callerData.email,
          phone: callerData.phone,
          avatar: callerData.avatar || { id: callerData.id, imageUrl: `https://picsum.photos/seed/${callerData.id}/200/200`, description: 'User avatar', imageHint: 'person avatar' },
          online: callerData.online || false,
          lastSeen: callerData.lastSeen
        };
        setIncomingCall({ ...call, id: call.id, caller });
      }
    };
    handleIncomingCall();

    if (incomingCallsData && incomingCallsData.length === 0) {
        setIncomingCall(null);
    }
  }, [incomingCallsData, firestore, incomingCall?.id]);

  useEffect(() => {
    if (firestoreUsers) {
        const updatedUsers = firestoreUsers.map(fUser => {
            const mockUser = mockUsers.find(mUser => mUser.id === fUser.id);
            return {
                id: fUser.id,
                name: fUser.name,
                email: fUser.email,
                phone: fUser.phone,
                avatar: fUser.avatar || mockUser?.avatar || { id: fUser.id, imageUrl: `https://picsum.photos/seed/${fUser.id}/200/200`, description: 'User avatar', imageHint: 'person avatar' },
                online: fUser.online,
                lastSeen: fUser.lastSeen,
                chatBackgroundImage: fUser.chatBackgroundImage,
            };
        });
        setAllUsers(prevUsers => {
            const userMap = new Map(prevUsers.map(u => [u.id, u]));
            updatedUsers.forEach(u => userMap.set(u.id, u));
            return Array.from(userMap.values());
        });
    }
  }, [firestoreUsers]);

  useEffect(() => {
    if (!authUser?.uid || !firestore) return;

    const userStatusRef = doc(firestore, 'users', authUser.uid);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        updateDoc(userStatusRef, {
            online: false,
            lastSeen: serverTimestamp(),
        });
      } else {
        updateDoc(userStatusRef, {
            online: true,
        });
      }
    };

    // Set user online on initial load
    updateDoc(userStatusRef, { online: true });

    const onUnload = () => {
        updateDoc(userStatusRef, {
            online: false,
            lastSeen: serverTimestamp(),
        });
    };

    // Listen for tab visibility changes
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', onUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [authUser?.uid, firestore]);


  const chatsQuery = useMemoFirebase(() => 
    authUser ? query(collection(firestore, 'chats'), where('userIds', 'array-contains', authUser.uid)) : null, 
  [firestore, authUser]);

  const { data: chats, isLoading: chatsLoading } = useCollection<Chat>(chatsQuery);

  const messagesQuery = useMemoFirebase(() =>
    selectedChatId ? query(collection(firestore, 'chats', selectedChatId, 'messages'), where('chatId', '==', selectedChatId)) : null,
  [firestore, selectedChatId]);

  const { data: messages, isLoading: messagesLoading } = useCollection<Message>(messagesQuery);
  
  const [callId, setCallId] = useState<string | undefined>(undefined);

  const setSelectedChatId = useCallback((chatId: string | null) => {
    if (chatId && authUser?.uid) {
        const chatRef = doc(firestore, 'chats', chatId);
        updateDoc(chatRef, {
            [`unreadCount.${authUser.uid}`]: 0
        });
    }
    _setSelectedChatId(chatId);
  }, [authUser?.uid, firestore]);

  useEffect(() => {
    if (!selectedChatId) return;
  
    const q = query(collection(firestore, 'calls'), where('chatId', '==', selectedChatId));
  
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        setCallId(snapshot.docs[0].id);
      } else {
        setCallId(undefined);
      }
    });
  
    return () => unsubscribe();
  }, [selectedChatId, firestore]);

  useEffect(() => {
    if (!selectedChatId && chats && chats.length > 0) {
      const sortedChats = [...chats].sort((a, b) => {
        const timeA = a.lastMessageTimestamp?.toMillis() ?? 0;
        const timeB = b.lastMessageTimestamp?.toMillis() ?? 0;
        return timeB - timeA;
      });
      setSelectedChatId(sortedChats[0].id);
    }
  }, [chats, selectedChatId, setSelectedChatId]);


  const handleSendMessage = (chatId: string, content: { text: string; attachment?: { type: 'image'; url: string } }) => {
    if (!authUser || (!content.text.trim() && !content.attachment)) return;
    
    const messagesCol = collection(firestore, 'chats', chatId, 'messages');
    
    const newMessage: Omit<Message, 'id'> = {
      chatId,
      senderId: authUser.uid,
      text: content.text,
      timestamp: serverTimestamp() as Timestamp,
      attachment: content.attachment || null,
      type: 'text',
    };
    
    addDocumentNonBlocking(messagesCol, newMessage);

    const chatRef = doc(firestore, 'chats', chatId);
    const currentChat = chats?.find(c => c.id === chatId);
    const unreadUpdates = currentChat?.participants
        .filter(uid => uid !== authUser.uid)
        .reduce((acc, uid) => ({ ...acc, [`unreadCount.${uid}`]: increment(1) }), {});
    
    updateDocumentNonBlocking(chatRef, {
        lastMessage: content.attachment ? 'Sent an image' : content.text.trim(),
        lastMessageTimestamp: serverTimestamp(),
        ...unreadUpdates,
    });
  };
  
  const loggedInUserDetails = useMemo(() => {
     if (!authUser) return null;
     const foundUser = allUsers.find(u => u.id === authUser.uid);
     if (foundUser) return foundUser;
     
     // Fallback if user is not in the list yet
     return { id: authUser.uid, name: authUser.displayName || authUser.email || 'New User', email: authUser.email!, phone: authUser.phoneNumber, avatar: { id: authUser.uid, imageUrl: `https://picsum.photos/seed/${authUser.uid}/200/200`, description: 'New user avatar', imageHint: 'person avatar' }, online: true, lastSeen: serverTimestamp() as Timestamp };
  }, [authUser, allUsers]);

  const handleAddContact = async (phone: string) => {
    if (!authUser || !phone) return;

    const usersRef = collection(firestore, 'users');
    const q = query(usersRef, where("phone", "==", phone));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      toast({
        variant: "destructive",
        title: "User not found",
        description: `No user found with the phone number: ${phone}`,
      });
      return;
    }

    const targetUser = querySnapshot.docs[0].data() as FirestoreUser;
    const targetUserId = querySnapshot.docs[0].id;

    if (targetUserId === authUser.uid) {
        toast({
          variant: "destructive",
          title: "Cannot Add Yourself",
          description: "You can't add yourself as a contact.",
        });
        return;
    }

    const chatsRef = collection(firestore, 'chats');
    const existingChatQuery = query(chatsRef, 
        where('type', '==', 'direct'),
        where('userIds', 'array-contains', authUser.uid)
    );

    const existingChatSnapshot = await getDocs(existingChatQuery);
    const chatExists = existingChatSnapshot.docs.some(doc => doc.data().userIds.includes(targetUserId));

    if (chatExists) {
        const existingChat = existingChatSnapshot.docs.find(doc => doc.data().userIds.includes(targetUserId));
        if(existingChat) {
          setSelectedChatId(existingChat.id);
        }
        toast({
          title: "Chat Already Exists",
          description: `You already have a chat with ${targetUser.name}.`,
        });
        setAddContactOpen(false);
        return;
    }

    const unreadCount = { [authUser.uid]: 0, [targetUserId]: 0 };

    const newChat = {
        type: 'direct',
        userIds: [authUser.uid, targetUserId],
        participants: [authUser.uid, targetUserId], // For compatibility with existing structure
        createdAt: serverTimestamp(),
        lastMessage: "Chat created",
        lastMessageTimestamp: serverTimestamp(),
        unreadCount,
    };

    const newChatRef = await addDoc(chatsRef, newChat);
    setSelectedChatId(newChatRef.id);
    setAddContactOpen(false);
  }

  const handleCreateGroup = async (groupName: string, memberIds: string[]) => {
    if (!authUser || !groupName || memberIds.length === 0) {
        toast({
            variant: "destructive",
            title: "Group creation failed",
            description: "Please provide a group name and select at least one member.",
        });
        return;
    }

    const allMemberIds = [...new Set([authUser.uid, ...memberIds])];
    const unreadCount = allMemberIds.reduce((acc, uid) => ({ ...acc, [uid]: 0 }), {});

    const newGroupChat = {
        type: 'group',
        name: groupName,
        userIds: allMemberIds,
        participants: allMemberIds,
        createdAt: serverTimestamp(),
        lastMessage: `Group created by ${loggedInUserDetails?.name}`,
        lastMessageTimestamp: serverTimestamp(),
        unreadCount,
    };

    const chatsRef = collection(firestore, 'chats');
    const newChatRef = await addDoc(chatsRef, newGroupChat);
    
    setSelectedChatId(newChatRef.id);
    setCreateGroupOpen(false);
    toast({
        title: "Group created!",
        description: `Group "${groupName}" has been successfully created.`,
    });
};

  if (isUserLoading || !loggedInUserDetails) {
    return (
        <div className="flex h-screen items-center justify-center bg-background">
            <div className="text-center">
                <h2 className="text-2xl font-semibold text-foreground">Loading Chat...</h2>
                <p className="text-muted-foreground">Please wait while we get things ready.</p>
            </div>
        </div>
    );
  }

  const selectedChat = chats?.find(chat => chat.id === selectedChatId);
  const otherUsers = allUsers.filter(u => u.id !== loggedInUserDetails.id);
  
  const handleAnswerCall = () => {
    if (!incomingCall) return;
    const isVideo = incomingCall.offer.sdp.includes('m=video');
    router.push(`/call/${incomingCall.chatId}?callId=${incomingCall.id}${isVideo ? '&video=true' : ''}`);
    setIncomingCall(null);
  };
  
  const handleDeclineCall = async () => {
    if (!incomingCall || !authUser) return;
    
    const { chatId, id: callId } = incomingCall;

    if (!chatId || !callId) {
        console.error("Cannot decline call: chatId or callId is missing from incomingCall object.");
        setIncomingCall(null);
        return;
    }

    // Log declined call message
    const messagesCol = collection(firestore, 'chats', chatId, 'messages');
    const callMessage: Omit<Message, 'id'> = {
      chatId: chatId,
      senderId: authUser.uid,
      text: 'Call declined',
      timestamp: serverTimestamp() as Timestamp,
      type: 'call',
      call: {
        duration: 0,
        status: 'declined',
      }
    };
    await addDoc(messagesCol, callMessage);
    
    // Update chat last message
    const chatDocRef = doc(firestore, 'chats', chatId);
    await updateDoc(chatDocRef, {
        lastMessage: 'Call declined',
        lastMessageTimestamp: serverTimestamp(),
    });

    // Delete call document
    const callDocRef = doc(firestore, 'calls', callId);
    await deleteDoc(callDocRef);
    
    setIncomingCall(null);
  };

  return (
    <>
    <div className="w-full h-screen">
      <SidebarProvider>
        <Sidebar collapsible="icon" className="max-w-[350px]">
          <SidebarHeader>
            <SidebarTrigger />
          </SidebarHeader>
          {chats && (
            <ChatList
              chats={chats}
              selectedChatId={selectedChatId}
              onSelectChat={setSelectedChatId}
              loggedInUser={loggedInUserDetails}
              users={allUsers}
              onAddContact={() => setAddContactOpen(true)}
              onCreateGroup={() => setCreateGroupOpen(true)}
            />
          )}
           <SidebarFooter>
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton onClick={() => setSettingsOpen(true)} tooltip="Settings">
                        <SettingsIcon />
                        <span className='w-full'>Settings</span>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
            <div className="flex items-center gap-3 p-3">
                <UserAvatar user={loggedInUserDetails} className="w-10 h-10" />
                <div className="flex flex-col text-sm">
                    <span className="font-semibold text-sidebar-foreground">{loggedInUserDetails.name}</span>
                </div>
            </div>
        </SidebarFooter>
        </Sidebar>
        <SidebarInset className="p-0 m-0 md:m-0 md:rounded-none">
          {selectedChat && loggedInUserDetails ? (
            <ChatView
              chat={selectedChat}
              messages={messages ? messages.sort((a,b) => (a.timestamp?.toMillis() ?? 0) - (b.timestamp?.toMillis() ?? 0)) : []}
              users={allUsers}
              loggedInUser={loggedInUserDetails}
              onSendMessage={handleSendMessage}
              callId={callId}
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
    <AddContactDialog 
        isOpen={isAddContactOpen}
        onOpenChange={setAddContactOpen}
        onAddContact={handleAddContact}
    />
    <SettingsDialog
        isOpen={isSettingsOpen}
        onOpenChange={setSettingsOpen}
        user={loggedInUserDetails}
    />
    <CreateGroupDialog
        isOpen={isCreateGroupOpen}
        onOpenChange={setCreateGroupOpen}
        users={otherUsers}
        onCreateGroup={handleCreateGroup}
    />
    {incomingCall && (
      <AlertDialog open onOpenChange={(open) => { if(!open) handleDeclineCall() } }>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Incoming Call</AlertDialogTitle>
            <AlertDialogDescription>
              {incomingCall.caller?.name || 'Someone'} is calling you.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="destructive" onClick={handleDeclineCall}>Decline</Button>
            <Button onClick={handleAnswerCall}>Answer</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )}
    </>
  );
}
