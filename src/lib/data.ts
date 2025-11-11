import type { ImagePlaceholder } from './placeholder-images';
import { PlaceHolderImages } from './placeholder-images';

export type User = {
  id: string;
  name: string;
  avatar: ImagePlaceholder;
  online: boolean;
};

export type Message = {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  timestamp: Date | string;
  attachment?: {
    type: 'image';
    url: string;
  };
};

export type Chat = {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  participants: string[];
  avatar?: ImagePlaceholder;
  lastMessage?: string;
  lastMessageTimestamp?: Date | string;
};

const findImage = (id: string): ImagePlaceholder => {
    const img = PlaceHolderImages.find(p => p.id === id);
    if (!img) {
      // Fallback in case image is not found
      return { id: 'fallback', imageUrl: 'https://picsum.photos/seed/fallback/200/200', description: 'Fallback image', imageHint: 'abstract' };
    }
    return img;
};

export const users: User[] = [
  { id: 'user1', name: 'You', avatar: findImage('user1'), online: true },
  { id: 'user2', name: 'Alice', avatar: findImage('user2'), online: true },
  { id: 'user3', name: 'Bob', avatar: findImage('user3'), online: false },
  { id: 'user4', name: 'Charlie', avatar: findImage('user4'), online: true },
  { id: 'user5', name: 'Diana', avatar: findImage('user5'), online: false },
  { id: 'user6', name: 'Eve', avatar: findImage('user6'), online: true },
];

export const loggedInUser = users[0];

const now = new Date();

export const chats: Chat[] = [
  {
    id: 'chat1',
    type: 'group',
    name: 'Weekend Trip',
    participants: ['user1', 'user2', 'user4', 'user6'],
    avatar: findImage('group1'),
    lastMessage: 'Sounds good to me!',
    lastMessageTimestamp: new Date(now.getTime() - 1000 * 60 * 5).toISOString(),
  },
  {
    id: 'chat2',
    type: 'direct',
    participants: ['user1', 'user2'],
    lastMessage: 'Hey, are you free for a call tomorrow?',
    lastMessageTimestamp: new Date(now.getTime() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'chat3',
    type: 'direct',
    participants: ['user1', 'user3'],
    lastMessage: 'Can you send me the report?',
    lastMessageTimestamp: new Date(now.getTime() - 1000 * 60 * 60 * 2).toISOString(),
  },
  {
    id: 'chat4',
    type: 'group',
    name: 'Project Phoenix',
    participants: ['user1', 'user3', 'user4', 'user5'],
    avatar: findImage('group2'),
    lastMessage: 'Let\'s sync up at 3 PM.',
    lastMessageTimestamp: new Date(now.getTime() - 1000 * 60 * 60 * 8).toISOString(),
  },
  {
    id: 'chat5',
    type: 'direct',
    participants: ['user1', 'user5'],
    lastMessage: 'Happy birthday! 🎉',
    lastMessageTimestamp: new Date(now.getTime() - 1000 * 60 * 60 * 24).toISOString(),
  },
  {
    id: 'chat6',
    type: 'direct',
    participants: ['user1', 'user6'],
    lastMessage: 'I shared the files with you.',
    lastMessageTimestamp: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  },
];

export const messages: Message[] = [
  {
    id: 'msg1',
    chatId: 'chat1',
    senderId: 'user2',
    text: 'Hey everyone! Are we still on for the weekend trip?',
    timestamp: new Date(now.getTime() - 1000 * 60 * 10).toISOString(),
  },
  {
    id: 'msg2',
    chatId: 'chat1',
    senderId: 'user4',
    text: 'Yes! I\'m so excited. I\'ve already packed my bags. 🎒',
    timestamp: new Date(now.getTime() - 1000 * 60 * 8).toISOString(),
  },
  {
    id: 'msg3',
    chatId: 'chat1',
    senderId: 'user1',
    text: 'Great! I\'ll be driving. Anyone need a ride?',
    timestamp: new Date(now.getTime() - 1000 * 60 * 6).toISOString(),
  },
  {
    id: 'msg4',
    chatId: 'chat1',
    senderId: 'user6',
    text: 'Sounds good to me!',
    timestamp: new Date(now.getTime() - 1000 * 60 * 5).toISOString(),
  },
  {
    id: 'msg5',
    chatId: 'chat2',
    senderId: 'user2',
    text: 'Hey, are you free for a call tomorrow?',
    timestamp: new Date(now.getTime() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'msg6',
    chatId: 'chat3',
    senderId: 'user3',
    text: 'Can you send me the report?',
    timestamp: new Date(now.getTime() - 1000 * 60 * 60 * 2).toISOString(),
  },
];