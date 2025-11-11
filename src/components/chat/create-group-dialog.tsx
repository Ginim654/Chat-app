'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { UserAvatar } from './user-avatar';
import { Checkbox } from '@/components/ui/checkbox';
import type { User } from '@/lib/data';

interface CreateGroupDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  users: User[];
  onCreateGroup: (groupName: string, memberIds: string[]) => Promise<void>;
}

export function CreateGroupDialog({ isOpen, onOpenChange, users, onCreateGroup }: CreateGroupDialogProps) {
  const [groupName, setGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const handleUserSelect = (userId: string) => {
    setSelectedUsers(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async () => {
    if (!groupName || selectedUsers.length === 0) return;
    setIsLoading(true);
    await onCreateGroup(groupName, selectedUsers);
    setIsLoading(false);
    // Reset state on close
    setGroupName('');
    setSelectedUsers([]);
  };
  
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setGroupName('');
      setSelectedUsers([]);
      setIsLoading(false);
    }
    onOpenChange(open);
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px] flex flex-col">
        <DialogHeader>
          <DialogTitle>Create a new group</DialogTitle>
          <DialogDescription>
            Give your group a name and add members.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="group-name" className="text-right">
              Group Name
            </Label>
            <Input
              id="group-name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="col-span-3"
              placeholder="My awesome group"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Select Members</Label>
            <ScrollArea className="h-[200px] border rounded-md p-2">
                <div className='space-y-2'>
                {users.map(user => (
                    <div
                    key={user.id}
                    className="flex items-center justify-between p-2 rounded-md hover:bg-muted"
                    >
                    <div className="flex items-center gap-3">
                        <UserAvatar user={user} className="w-8 h-8" />
                        <span>{user.name}</span>
                    </div>
                    <Checkbox
                        id={`user-${user.id}`}
                        checked={selectedUsers.includes(user.id)}
                        onCheckedChange={() => handleUserSelect(user.id)}
                    />
                    </div>
                ))}
                </div>
            </ScrollArea>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isLoading || !groupName || selectedUsers.length === 0}>
            {isLoading ? 'Creating...' : 'Create Group'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
