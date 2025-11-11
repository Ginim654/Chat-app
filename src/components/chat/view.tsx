
"use client";

import { useEffect, useRef, useState } from 'react';
import { Paperclip, Phone, PhoneMissed, PhoneOff, Send, Smile, Video, VideoOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import type { Chat, Message, User } from '@/lib/data';
import { UserAvatar } from './user-avatar';
import { cn } from '@/lib/utils';
import { ClientTimestamp } from './timestamp';
import Image from 'next/image';
import type { Timestamp } from 'firebase/firestore';
import { format, formatDistanceToNow } from 'date-fns';
import Link from 'next/link';

interface ChatViewProps {
  chat: Chat;
  messages: Message[];
  users: User[];
  loggedInUser: User;
  onSendMessage: (chatId: string, content: { text: string; attachment?: { type: 'image', url: string } }) => void;
  callId?: string;
}

function formatLastSeen(lastSeen: Timestamp | Date | undefined) {
    if (!lastSeen) return 'a long time ago';
    const date = lastSeen instanceof Date ? lastSeen : lastSeen.toDate();
    return formatDistanceToNow(date, { addSuffix: true });
}

const formatCallDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
};

export function ChatView({ chat, messages, users, loggedInUser, onSendMessage, callId }: ChatViewProps) {
  const [inputValue, setInputValue] = useState('');
  const scrollAreaViewport = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getChatDetails = () => {
    if (chat.type === 'group') {
      const participantDetails = chat.participants.map(pId => users.find(u => u.id === pId)).filter(Boolean) as User[];
      return { name: chat.name!, description: `${participantDetails.length} members`, participants: participantDetails, onlineStatus: null };
    }
    const otherUserId = chat.participants.find(p => p !== loggedInUser.id);
    const otherUser = users.find(u => u.id === otherUserId);
    
    const onlineStatus = otherUser 
      ? otherUser.online 
        ? 'Online' 
        : `last seen ${formatLastSeen(otherUser.lastSeen)}`
      : 'Offline';

    return { name: otherUser?.name || 'Unknown', description: otherUser?.online ? 'Online' : 'Offline', participants: [otherUser].filter(Boolean) as User[], onlineStatus };
  };

  const { name, description, participants, onlineStatus } = getChatDetails();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const imageUrl = event.target?.result as string;
        onSendMessage(chat.id, { text: '', attachment: { type: 'image', url: imageUrl } });
      };
      reader.readAsDataURL(file);
    }
    // Reset file input
    if (e.target) {
        e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim()) {
      onSendMessage(chat.id, { text: inputValue.trim() });
      setInputValue('');
    }
  };

  useEffect(() => {
    if (scrollAreaViewport.current) {
      scrollAreaViewport.current.scrollTo({ top: scrollAreaViewport.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages]);
  
  const backgroundStyle = loggedInUser.chatBackgroundImage
    ? { backgroundImage: `url(${loggedInUser.chatBackgroundImage})` }
    : {};
  
  return (
    <div className="flex flex-col h-full bg-background">
      {/* Top Bar */}
      <div className="flex items-center justify-between p-4 border-b flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex -space-x-2 overflow-hidden">
            {participants.slice(0, 3).map(p => p ? <UserAvatar key={p.id} user={p} className="w-10 h-10" /> : null)}
          </div>
          <div>
            <h2 className="text-lg font-semibold">{name}</h2>
            <p className="text-sm text-muted-foreground">{onlineStatus || description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
            <Link href={`/call/${chat.id}?caller=true`} passHref>
              <Button variant="ghost" size="icon"><Phone className="w-5 h-5" /></Button>
            </Link>
            <Link href={`/call/${chat.id}?video=true&caller=true`} passHref>
              <Button variant="ghost" size="icon"><Video className="w-5 h-5" /></Button>
            </Link>
        </div>
      </div>

      {/* Message List */}
      <ScrollArea className="flex-1 bg-cover bg-center relative" style={backgroundStyle} viewportRef={scrollAreaViewport}>
        {loggedInUser.chatBackgroundImage && <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" />}
        <div className="p-4 md:p-6 space-y-2 relative z-10">
          {messages.map((message, index) => {
            if (message.type === 'call') {
                const isSender = message.senderId === loggedInUser.id;
                const callStatusText = {
                    ended: `Call ended · ${formatCallDuration(message.call?.duration || 0)}`,
                    missed: isSender ? 'Call not answered' : 'Missed call',
                    declined: isSender ? 'Call declined by user' : 'You declined the call',
                };
                const Icon = message.call?.status === 'missed' ? PhoneMissed : PhoneOff;

                return (
                    <div key={message.id} className="flex justify-center items-center my-4">
                        <div className="text-xs text-muted-foreground flex items-center gap-2 bg-muted px-3 py-1 rounded-full">
                           <Icon className="w-3 h-3" />
                           <span>{callStatusText[message.call!.status]}</span>
                           {message.timestamp && <span>at {format(message.timestamp.toDate(), 'p')}</span>}
                        </div>
                    </div>
                );
            }

            const sender = users.find(u => u.id === message.senderId);
            if (!sender) return null;
            const isCurrentUser = sender.id === loggedInUser.id;
            const showAvatar = !isCurrentUser && (index === 0 || messages[index - 1].senderId !== message.senderId || messages[index - 1].type === 'call');
            
            return (
              <div key={message.id} className={cn("flex items-end gap-3", isCurrentUser && "justify-end")}>
                {!isCurrentUser && (
                  <div className="w-8 h-8 shrink-0">
                    {showAvatar && <UserAvatar user={sender} className="w-8 h-8" />}
                  </div>
                )}
                <div className={cn(
                  "group relative max-w-xs md:max-w-md lg:max-w-lg px-3 py-2 rounded-2xl transition-all duration-300 animate-in fade-in-20 slide-in-from-bottom-4",
                   isCurrentUser ? "bg-primary text-primary-foreground rounded-br-md" : "bg-secondary text-secondary-foreground rounded-bl-md",
                  message.attachment && "p-1 bg-transparent"
                )}>
                  {!isCurrentUser && showAvatar && !message.attachment && message.text && chat.type === 'group' && <p className="text-xs font-semibold mb-1 text-accent px-1">{sender.name}</p>}
                  
                  {message.attachment ? (
                    <div className="relative">
                      <Image 
                        src={message.attachment.url}
                        alt="attachment"
                        width={300}
                        height={300}
                        className="rounded-xl object-cover"
                      />
                       {message.text && <p className="text-sm whitespace-pre-wrap p-2">{message.text}</p>}
                    </div>
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{message.text}</p>
                  )}
                  
                  {message.timestamp && (
                    <p className="absolute -bottom-5 text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                      <ClientTimestamp timestamp={message.timestamp as Timestamp} />
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
      
      <Separator />

      {/* Message Form */}
      <div className="p-4 bg-background/80 backdrop-blur-sm flex-shrink-0">
        <form onSubmit={handleSubmit} className="flex items-center gap-4">
          <div className="relative flex-1">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a message..."
              className="pr-24 rounded-full h-12"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                <Button type="button" variant="ghost" size="icon"><Smile className="w-5 h-5 text-muted-foreground" /></Button>
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    className="hidden"
                    accept="image/*"
                />
                <Button type="button" variant="ghost" size="icon" onClick={() => fileInputRef.current?.click()}>
                    <Paperclip className="w-5 h-5 text-muted-foreground" />
                </Button>
            </div>
          </div>
          <Button type="submit" size="icon" className="w-12 h-12 rounded-full bg-accent hover:bg-accent/90">
            <Send className="w-5 h-5" />
          </Button>
        </form>
      </div>
    </div>
  );
}

    