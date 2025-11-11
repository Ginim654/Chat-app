
'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { Switch } from '@/components/ui/switch';
import { UserAvatar } from './chat/user-avatar';
import { useToast } from '@/hooks/use-toast';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import type { User } from '@/lib/data';
import { useTheme } from 'next-themes';
import { signOut } from 'firebase/auth';
import Image from 'next/image';

interface SettingsDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  user: User;
}

const settingsSchema = z.object({
  name: z.string().min(1, 'Name is required'),
});

export function SettingsDialog({ isOpen, onOpenChange, user }: SettingsDialogProps) {
  const firestore = useFirestore();
  const auth = useAuth();
  const { user: authUser } = useUser();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [isLoading, setIsLoading] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(theme === 'dark');

  useEffect(() => {
    setIsDarkTheme(theme === 'dark');
  }, [theme]);
  
  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: { name: user.name },
  });

  useEffect(() => {
    if (user) {
      reset({ name: user.name });
    }
  }, [user, reset]);

  const handleSave = async (data: { name: string }) => {
    if (!authUser) return;
    setIsLoading(true);

    const userRef = doc(firestore, 'users', authUser.uid);
    updateDocumentNonBlocking(userRef, { name: data.name });
    
    toast({
        title: 'Settings Saved',
        description: 'Your profile has been updated.',
    });
    onOpenChange(false);
    setIsLoading(false);
  };

  const handleProfilePicSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && authUser) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const newAvatarUrl = e.target?.result as string;
            const userRef = doc(firestore, 'users', authUser.uid);
            updateDocumentNonBlocking(userRef, { avatar: { imageUrl: newAvatarUrl, imageHint: user.avatar.imageHint, description: user.avatar.description, id: user.avatar.id } });
            toast({
                title: "Profile picture updated!",
                description: "Your new picture has been saved.",
              });
        };
        reader.readAsDataURL(file);
    }
  };
  
  const handleChatBgSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && authUser) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const newBgUrl = e.target?.result as string;
            const userRef = doc(firestore, 'users', authUser.uid);
            updateDocumentNonBlocking(userRef, { chatBackgroundImage: newBgUrl });
            toast({
                title: "Chat background updated!",
                description: "Your new background has been saved.",
              });
        };
        reader.readAsDataURL(file);
    }
  };
  
  const removeChatBackground = () => {
    if (!authUser) return;
    const userRef = doc(firestore, 'users', authUser.uid);
    updateDocumentNonBlocking(userRef, { chatBackgroundImage: null });
    toast({
        title: "Chat background removed.",
    });
  }


  const handleThemeChange = (checked: boolean) => {
    const newTheme = checked ? 'dark' : 'light';
    setTheme(newTheme);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Manage your account settings and preferences.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleSave)} className="space-y-6">
          <div className="space-y-2">
            <Label>Profile Picture</Label>
            <div className="flex items-center gap-4">
              <UserAvatar user={user} className="w-16 h-16" />
              <input
                id="picture"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleProfilePicSelect}
              />
               <Button type="button" variant="outline" onClick={() => document.getElementById('picture')?.click()}>
                Change
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" {...register('name')} />
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-2">
            <Label>Chat Background</Label>
            <div className="flex items-center gap-4">
                {user.chatBackgroundImage ? (
                     <Image src={user.chatBackgroundImage} alt="Chat background preview" width={64} height={64} className="w-16 h-16 rounded-md object-cover" />
                ) : (
                    <div className="w-16 h-16 rounded-md bg-muted flex items-center justify-center text-xs text-muted-foreground">None</div>
                )}
               <input
                id="chat-bg"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleChatBgSelect}
              />
               <div className="flex flex-col gap-2">
                <Button type="button" variant="outline" onClick={() => document.getElementById('chat-bg')?.click()}>
                    Change
                </Button>
                {user.chatBackgroundImage && (
                    <Button type="button" variant="ghost" size="sm" onClick={removeChatBackground}>
                        Remove
                    </Button>
                )}
               </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                  <Label>Theme</Label>
                   <DialogDescription>
                    Switch between light and dark mode.
                   </DialogDescription>
              </div>
              <Switch
                checked={isDarkTheme}
                onCheckedChange={handleThemeChange}
              />
          </div>
          
          <DialogFooter className="sm:justify-between">
            <Button type="button" variant="destructive" onClick={() => signOut(auth)}>
              Sign Out
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { SettingsDialog as Settings };
