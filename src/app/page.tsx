'use client';

import { useUser } from '@/firebase';
import { ChatApp } from '@/components/chatapp';
import { AuthPage } from '@/components/auth/page';

export default function Home() {
  const { user, isUserLoading } = useUser();

  if (isUserLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <h2 className="text-2xl font-semibold text-foreground">Loading...</h2>
          <p className="text-muted-foreground">Please wait while we get things ready.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <main>
      <ChatApp />
    </main>
  );
}
