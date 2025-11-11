
'use client';

import { useEffect, useRef, useState, Suspense, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Mic, MicOff, Video, VideoOff, PhoneOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import type { Chat, User as ChatUser, FirestoreUser, Message } from '@/lib/data';
import { doc, collection, addDoc, onSnapshot, updateDoc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { UserAvatar } from '@/components/chat/user-avatar';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';

const servers = {
  iceServers: [
    {
      urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'],
    },
  ],
  iceCandidatePoolSize: 10,
};


function CallPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const { user: authUser } = useUser();
  const { toast } = useToast();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [hasMediaPermission, setHasMediaPermission] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [callId, setCallId] = useState<string | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callStartTime, setCallStartTime] = useState<Date | null>(null);
  const [isCallConnected, setIsCallConnected] = useState(false);


  const pc = useRef<RTCPeerConnection | null>(null);
  const localStream = useRef<MediaStream | null>(null);

  const chatId = params.chatId as string;
  const isVideoCall = searchParams.get('video') === 'true';
  const isCaller = searchParams.get('caller') === 'true';

  const chatRef = useMemoFirebase(() => chatId ? doc(firestore, 'chats', chatId) : null, [firestore, chatId]);
  const { data: chat } = useDoc<Chat>(chatRef);

  const otherUserId = useMemo(() => chat?.userIds.find(p => p !== authUser?.uid), [chat, authUser]);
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
  }, [isVideoCall]);

  useEffect(() => {
    const startMedia = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: isVideoCall, audio: true });
            localStream.current = stream;
            if (localVideoRef.current) {
                localVideoRef.current.srcObject = stream;
            }
            setHasMediaPermission(true);
        } catch (error) {
            console.error('Error accessing camera/mic:', error);
            setHasMediaPermission(false);
            toast({
                variant: 'destructive',
                title: 'Media Access Denied',
                description: 'Please enable camera and microphone permissions.',
            });
        }
    };

    startMedia();

    return () => {
        localStream.current?.getTracks().forEach(track => track.stop());
    }
  }, [isVideoCall, toast]);


  useEffect(() => {
    if (!hasMediaPermission || !authUser?.uid || !firestore || !chatId || !otherUserId) {
        return;
    }

    let isCallActive = true;
    let unsubscribeCallDoc: (()=>void) | undefined;
    let unsubscribeCandidates: (()=>void) | undefined;

    const setupPeerConnection = () => {
        pc.current = new RTCPeerConnection(servers);
        
        const remoteMediaStream = new MediaStream();
        setRemoteStream(remoteMediaStream);
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteMediaStream;
        }
        
        pc.current.onconnectionstatechange = () => {
          if (pc.current?.connectionState === 'connected') {
            setIsCallConnected(true);
            setCallStartTime(new Date());
          }
        }

        pc.current.ontrack = (event) => {
            event.streams[0].getTracks().forEach(track => {
                remoteMediaStream.addTrack(track);
            });
        };
    };

    const setupCall = async () => {
        if (!localStream.current || !otherUserId) return;
        
        setupPeerConnection();
        if (!pc.current) return;

        localStream.current?.getTracks().forEach(track => {
            pc.current?.addTrack(track, localStream.current!);
        });

        const callDocRef = doc(collection(firestore, 'calls'));
        const offerCandidates = collection(callDocRef, 'offerCandidates');
        
        setCallId(callDocRef.id);

        pc.current.onicecandidate = async (event) => {
            if (event.candidate) {
                await addDoc(offerCandidates, event.candidate.toJSON());
            }
        };

        const offerDescription = await pc.current.createOffer();
        await pc.current.setLocalDescription(offerDescription);
        
        const offer = {
            sdp: offerDescription.sdp,
            type: offerDescription.type,
        };
        
        await setDoc(callDocRef, { offer, callerId: authUser.uid, calleeId: otherUserId, chatId: chatId });

        unsubscribeCallDoc = onSnapshot(callDocRef, (snapshot) => {
            if (!isCallActive) return;
            const data = snapshot.data();
            if (pc.current && !pc.current.currentRemoteDescription && data?.answer) {
                const answerDescription = new RTCSessionDescription(data.answer);
                pc.current.setRemoteDescription(answerDescription);
            }
        });
        
        const answerCandidates = collection(callDocRef, 'answerCandidates');
        unsubscribeCandidates = onSnapshot(answerCandidates, (snapshot) => {
            if (!isCallActive) return;
            snapshot.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    const candidate = new RTCIceCandidate(change.doc.data());
                    pc.current?.addIceCandidate(candidate);
                }
            });
        });
    };
    
    const answerCall = async () => {
        if (!localStream.current) return;

        const callIdFromParams = searchParams.get('callId');
        if (!callIdFromParams) return;
        setCallId(callIdFromParams);
        
        setupPeerConnection();
        if (!pc.current) return;
        
        localStream.current?.getTracks().forEach(track => {
            pc.current?.addTrack(track, localStream.current!);
        });

        const callDocRef = doc(firestore, 'calls', callIdFromParams);
        const answerCandidates = collection(callDocRef, 'answerCandidates');

        pc.current.onicecandidate = async (event) => {
            if (event.candidate) {
                await addDoc(answerCandidates, event.candidate.toJSON());
            }
        };
        
        const callData = (await getDoc(callDocRef)).data();
        if (callData?.offer) {
            await pc.current.setRemoteDescription(new RTCSessionDescription(callData.offer));
            const answerDescription = await pc.current.createAnswer();
            await pc.current.setLocalDescription(answerDescription);

            const answer = {
                type: answerDescription.type,
                sdp: answerDescription.sdp,
            };

            await updateDoc(callDocRef, { answer });
            
            const offerCandidates = collection(callDocRef, 'offerCandidates');
            unsubscribeCandidates = onSnapshot(offerCandidates, (snapshot) => {
                if (!isCallActive) return;
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        let data = change.doc.data();
                        pc.current?.addIceCandidate(new RTCIceCandidate(data));
                    }
                });
            });
        }
    };
    
    if (isCaller) {
        setupCall();
    } else {
        answerCall();
    }
    
    return () => {
        isCallActive = false;
        if (unsubscribeCallDoc) unsubscribeCallDoc();
        if (unsubscribeCandidates) unsubscribeCandidates();
        pc.current?.close();
        pc.current = null;
    }
  }, [hasMediaPermission, authUser?.uid, firestore, chatId, otherUserId, isCaller, searchParams]);

  const logCall = async (currentChatId: string, status: 'ended' | 'missed' | 'declined') => {
    if (!currentChatId || !authUser?.uid) return;
    const duration = callStartTime ? Math.round((new Date().getTime() - callStartTime.getTime()) / 1000) : 0;
    
    const messagesCol = collection(firestore, 'chats', currentChatId, 'messages');
    const callMessageText = status === 'ended' ? 'Call ended' : (status === 'missed' ? 'Missed call' : 'Call declined');
    
    const callMessage: Omit<Message, 'id'> = {
      chatId: currentChatId,
      senderId: authUser.uid,
      text: callMessageText,
      timestamp: serverTimestamp() as Timestamp,
      type: 'call',
      call: {
        duration: status === 'ended' ? duration : 0,
        status: status,
      }
    };
    await addDoc(messagesCol, callMessage);
    
    // Also update the chat's last message timestamp
    const chatDocRef = doc(firestore, 'chats', currentChatId);
    let lastMessageText = '';
    if (status === 'ended') {
        lastMessageText = `Call ended · ${duration}s`;
    } else if (status === 'missed') {
        lastMessageText = isCaller ? 'Call not answered' : 'Missed call';
    } else {
        lastMessageText = 'Call declined';
    }
    updateDocumentNonBlocking(chatDocRef, {
        lastMessage: lastMessageText,
        lastMessageTimestamp: serverTimestamp(),
    });
  }

  const handleHangUp = async () => {
    const wasConnected = !!pc.current?.currentRemoteDescription;
    
    const currentChatId = params.chatId as string;

    if (currentChatId) {
        if (isCaller) {
            await logCall(currentChatId, wasConnected ? 'ended' : 'missed');
        } else {
            if (wasConnected) {
                await logCall(currentChatId, 'ended');
            } else {
                // If callee hangs up before connecting, it's a declined call
                await logCall(currentChatId, 'declined');
            }
        }
    }
    
    if (callId) {
        const callDocRef = doc(firestore, 'calls', callId);
        await deleteDoc(callDocRef).catch(e => console.error("Error cleaning up call document:", e));
    }

    pc.current?.close();
    router.push('/');
  };

  const toggleMute = () => {
    if(!localStream.current) return;
    localStream.current.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
        setIsMuted(!track.enabled);
    });
  };

  const toggleVideo = () => {
    if(!localStream.current) return;
    localStream.current.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
        setIsVideoEnabled(track.enabled);
    });
  };
  
  const showRemoteVideo = isCallConnected && remoteStream && remoteStream.active && remoteStream.getVideoTracks().some(t => t.readyState === 'live' && !t.muted);


  return (
    <div className="relative flex h-screen w-full flex-col items-center justify-center bg-black text-white">
      {/* Remote user view */}
       <video ref={remoteVideoRef} className="w-full h-full object-cover" autoPlay playsInline />
       <div className="absolute inset-0 flex items-center justify-center bg-black/30" hidden={showRemoteVideo}>
        <div className="text-center">
          {otherUser ? <UserAvatar user={otherUser} className="w-32 h-32 mx-auto border-4 border-gray-600" /> : <div className="w-32 h-32 rounded-full bg-gray-700 mx-auto" /> }
          <h2 className="mt-4 text-4xl font-bold">{otherUser?.name || 'Connecting...'}</h2>
          <p className="text-lg text-gray-400">{isCallConnected ? 'Connected' : (isCaller ? 'Calling...' : 'Ringing...')}</p>
        </div>
      </div>


      {/* Local user view */}
      <div className="absolute bottom-6 right-6 w-48 h-auto rounded-lg overflow-hidden border-2 border-gray-700 shadow-lg">
        <video ref={localVideoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
         { !hasMediaPermission && isVideoCall && (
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

      { !hasMediaPermission && (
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

    