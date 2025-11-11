
'use client';

import { useEffect, useRef, useState, Suspense, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Mic, MicOff, Video, VideoOff, PhoneOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import type { Chat, User as ChatUser, FirestoreUser } from '@/lib/data';
import { doc, collection } from 'firebase/firestore';
import { UserAvatar } from '@/components/chat/user-avatar';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

function CallPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const { user: authUser } = useUser();
  const { toast } = useToast();

  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);

  const chatId = params.chatId as string;
  const isVideoCall = searchParams.get('video') === 'true';

  const chatRef = useMemoFirebase(() => chatId ? doc(firestore, 'chats', chatId) : null, [firestore, chatId]);
  const { data: chat } = useDoc<Chat>(chatRef);

  const otherUserId = chat?.participants.find(p => p !== authUser?.uid);
  const userRef = useMemoFirebase(() => otherUserId ? doc(collection(firestore, 'users'), otherUserId) : null, [firestore, otherUserId]);
  const { data: otherFirestoreUser } = useDoc<FirestoreUser>(userRef);

  const otherUser = useMemo((): ChatUser | null => {
    if (!otherFirestoreUser) return null;
    return {
      id: otherFirestoreUser.id,
      name: otherFirestoreUser.name,
      email: otherFirestoreUser.email,
      phone: otherFirestoreUser.phone,
      avatar: otherFirestoreUser.avatar || { id: otherFirestoreUser.id, imageUrl: `https://picsum.photos/seed/${otherFirestoreUser.id}/200/200`, description: 'User avatar', imageHint: 'person avatar' },
      online: otherFirestoreUser.online || false,
      lastSeen: otherFirestoreUser.lastSeen,
    };
  }, [otherFirestoreUser]);

  useEffect(() => {
    setIsVideoEnabled(isVideoCall);

    const getCameraPermission = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: isVideoCall, audio: true });
        setHasCameraPermission(true);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (error) {
        console.error('Error accessing camera/mic:', error);
        setHasCameraPermission(false);
        toast({
          variant: 'destructive',
          title: 'Media Access Denied',
          description: 'Please enable camera and microphone permissions in your browser settings.',
        });
      }
    };

    if (chatId) {
      getCameraPermission();
    }
    
    return () => {
        // Stop media tracks on cleanup
        if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
        }
    }
  }, [chatId, isVideoCall, toast]);

  const handleHangUp = () => {
    router.push('/');
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
    if(videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getAudioTracks().forEach(track => track.enabled = !track.enabled);
    }
  };

  const toggleVideo = () => {
    setIsVideoEnabled(!isVideoEnabled);
     if(videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getVideoTracks().forEach(track => track.enabled = !track.enabled);
    }
  };

  if (!otherUser) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <p>Loading user information...</p>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen w-full flex-col items-center justify-center bg-black text-white">
      {/* Remote user view (Placeholder) */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="text-center">
          <UserAvatar user={otherUser} className="w-32 h-32 mx-auto border-4 border-gray-600" />
          <h2 className="mt-4 text-4xl font-bold">{otherUser.name}</h2>
          <p className="text-lg text-gray-400">Calling...</p>
        </div>
      </div>

      {/* Local user view */}
      <div className="absolute bottom-6 right-6 w-48 h-auto rounded-lg overflow-hidden border-2 border-gray-700 shadow-lg">
        <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
         { !hasCameraPermission && isVideoCall && (
            <div className="absolute inset-0 bg-black flex items-center justify-center text-center p-2">
                 <p className="text-xs text-white">Camera access is required for video calls.</p>
            </div>
         )}
      </div>

      {/* Call controls */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4 rounded-full bg-gray-800/80 p-3 backdrop-blur-sm">
        <Button
          variant="ghost"
          size="icon"
          className="h-14 w-14 rounded-full bg-gray-700 hover:bg-gray-600 text-white"
          onClick={toggleMute}
        >
          {isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-14 w-14 rounded-full bg-gray-700 hover:bg-gray-600 text-white"
          onClick={toggleVideo}
          disabled={!isVideoCall}
        >
          {isVideoEnabled ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}
        </Button>
        <Button
          variant="destructive"
          size="icon"
          className="h-14 w-14 rounded-full bg-red-600 hover:bg-red-700"
          onClick={handleHangUp}
        >
          <PhoneOff className="h-6 w-6" />
        </Button>
      </div>

      { !hasCameraPermission && (
          <div className="absolute top-6 max-w-md">
            <Alert variant="destructive">
                <AlertTitle>Camera & Microphone Access Required</AlertTitle>
                <AlertDescription>
                    Please allow camera and microphone access in your browser to use the calling feature.
                </AlertDescription>
            </Alert>
          </div>
      )}
    </div>
  );
}


export default function CallPageWrapper() {
    return (
        <Suspense fallback={<div>Loading Call...</div>}>
            <CallPage />
        </Suspense>
    )
}
