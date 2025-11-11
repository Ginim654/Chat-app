
"use client";

import { useState } from 'react';
import { Search, Users, Plus, UserPlus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { UserAvatar } from './user-avatar';
import type { Chat, User } from '@/lib/data';

interface ChatListProps {
  chats: Chat[];
  selectedChatId: string | null;
  onSelectChat: (id: string) => void;
  loggedInUser: User;
  users: User[];
  onAddContact: () => void;
  onCreateGroup: () => void;
}

export function ChatList({ chats, selectedChatId, onSelectChat, loggedInUser, users, onAddContact, onCreateGroup }: ChatListProps) {
  const [search, setSearch] = useState('');

  const getChatDetails = (chat: Chat) => {
    if (chat.type === 'group') {
      return { name: chat.name!, avatarUser: null, avatar: chat.avatar! };
    }
    const otherUserId = chat.participants.find(p => p !== loggedInUser.id);
    const otherUser = users.find(u => u.id === otherUserId);
    return { name: otherUser?.name || 'Unknown User', avatarUser: otherUser, avatar: null };
  };

  const filteredChats = chats.filter(chat => {
    const { name } = getChatDetails(chat);
    return name.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => {
      const timeA = a.lastMessageTimestamp ? a.lastMessageTimestamp.toMillis() : 0;
      const timeB = b.lastMessageTimestamp ? b.lastMessageTimestamp.toMillis() : 0;
      return timeB - timeA;
  });

  return (
    <div className="flex flex-col h-full bg-sidebar">
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
                <Users className="w-6 h-6 text-primary" />
                <h1 className="text-xl font-bold">Chats</h1>
            </div>
            <div className='flex items-center'>
              <Button variant="ghost" size="icon" onClick={onCreateGroup}>
                  <UserPlus className="w-5 h-5"/>
              </Button>
              <Button variant="ghost" size="icon" onClick={onAddContact}>
                  <Plus className="w-5 h-5"/>
              </Button>
            </div>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search chats..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <Separator />
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {filteredChats.map(chat => {
            const { name, avatarUser } = getChatDetails(chat);
            const hasUnread = chat.unreadCount && chat.unreadCount[loggedInUser.id] > 0;
            return (
              <button
                key={chat.id}
                className={cn(
                  'w-full text-left p-3 flex items-center gap-4 rounded-lg transition-colors',
                  selectedChatId === chat.id 
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground' 
                    : hasUnread 
                    ? 'bg-primary/20 hover:bg-primary/30'
                    : 'hover:bg-sidebar-accent/50'
                )}
                onClick={() => onSelectChat(chat.id)}
              >
                {avatarUser && <UserAvatar user={avatarUser} className="w-12 h-12" />}
                {!avatarUser && chat.avatar && (
                    <div className="relative w-12 h-12">
                        {chat.participants.slice(0, 2).map((participantId, index) => {
                            const user = users.find(u => u.id === participantId);
                            if (!user) return null;
                            return <UserAvatar key={user.id} user={user} className={cn("w-8 h-8 absolute", index === 0 ? "top-0 left-0" : "bottom-0 right-0 z-10")} />
                        })}
                    </div>
                )}
                {!avatarUser && !chat.avatar && (
                    <div className="w-12 h-12 h-12 rounded-full bg-muted flex items-center justify-center">
                        <Users className="w-6 h-6 text-muted-foreground" />
                    </div>
                )}
                <div className="flex-1 truncate">
                  <div className="flex items-center justify-between">
                    <p className={cn("font-semibold", hasUnread && "font-bold")}>{name}</p>
                    {chat.lastMessageTimestamp && (
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(chat.lastMessageTimestamp.toDate(), { addSuffix: true })}
                      </p>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground truncate">{chat.lastMessage}</p>
                </div>
                {hasUnread && <div className="w-2.5 h-2.5 rounded-full bg-blue-500 flex-shrink-0" />}
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
