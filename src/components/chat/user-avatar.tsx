import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import type { User } from '@/lib/data';

interface UserAvatarProps {
  user: User;
  className?: string;
}

export function UserAvatar({ user, className }: UserAvatarProps) {
  return (
    <div className="relative">
      <Avatar className={cn('border-2 border-background', className)}>
        <AvatarImage asChild src={user.avatar.imageUrl}>
            <Image
                src={user.avatar.imageUrl}
                width={40}
                height={40}
                alt={user.name}
                data-ai-hint={user.avatar.imageHint}
            />
        </AvatarImage>
        <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
      </Avatar>
      {user.online && (
        <span className="absolute bottom-0 right-0 block h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-background" />
      )}
    </div>
  );
}
