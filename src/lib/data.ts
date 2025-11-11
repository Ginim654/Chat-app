import type { ImagePlaceholder } from './placeholder-images';
import { PlaceHolderImages } from './placeholder-images';
import type { Timestamp } from 'firebase/firestore';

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
  timestamp: Timestamp;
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
  userIds: string[];
  avatar?: ImagePlaceholder;
  lastMessage?: string;
  lastMessageTimestamp?: Timestamp;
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
