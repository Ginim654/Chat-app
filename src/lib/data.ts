
import type { ImagePlaceholder } from './placeholder-images';
import { PlaceHolderImages } from './placeholder-images';
import type { Timestamp } from 'firebase/firestore';

export type User = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatar: ImagePlaceholder;
  online: boolean;
  lastSeen?: Timestamp | Date;
  chatBackgroundImage?: string;
};

// Represents the user structure in Firestore
export type FirestoreUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  createdAt: Timestamp;
  avatar?: ImagePlaceholder;
  online?: boolean;
  lastSeen?: Timestamp;
  chatBackgroundImage?: string;
}

export type Message = {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  timestamp: Timestamp;
  attachment?: {
    type: 'image';
    url: string;
  } | null;
  type?: 'text' | 'call';
  call?: {
    duration: number; // in seconds
    status: 'ended' | 'missed' | 'declined';
  }
};

export type Chat = {
  id:string;
  type: 'direct' | 'group';
  name?: string;
  participants: string[];
  userIds: string[];
  avatar?: ImagePlaceholder;
  lastMessage?: string;
  lastMessageTimestamp?: Timestamp;
  unreadCount?: { [key: string]: number };
};

export type Call = {
  id: string;
  callerId: string;
  calleeId: string;
  chatId: string;
  offer: {
    sdp: string;
    type: string;
  };
  answer?: {
    sdp: string;
    type: string;
  };
}

const findImage = (id: string): ImagePlaceholder => {
    const img = PlaceHolderImages.find(p => p.id === id);
    if (!img) {
      // Fallback in case image is not found
      return { id: 'fallback', imageUrl: 'https://picsum.photos/seed/fallback/200/200', description: 'Fallback image', imageHint: 'abstract' };
    }
    return img;
};

export const users: User[] = [
  { id: 'user1', name: 'You', email: 'you@example.com', phone: '+15551234567', avatar: findImage('user1'), online: true },
  { id: 'user2', name: 'Alice', email: 'alice@example.com', phone: null, avatar: findImage('user2'), online: true },
  { id: 'user3', name: 'Bob', email: 'bob@example.com', phone: null, avatar: findImage('user3-bob'), online: false },
  { id: 'user4', name: 'Charlie', email: 'charlie@example.com', phone: null, avatar: findImage('user4'), online: true },
  { id: 'user5', name: 'Diana', email: 'diana@example.com', phone: null, avatar: findImage('user5'), online: false },
  { id: 'user6', name: 'Eve', email: 'eve@example.com', phone: null, avatar: findImage('user6'), online: true },
];

export const loggedInUser = users[0];
