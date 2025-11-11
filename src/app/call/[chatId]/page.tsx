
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
            return stream;
        } catch (error) {
            console.error('Error accessing camera/mic:', error);
            setHasMediaPermission(false);
            toast({
                variant: 'destructive',
                title: 'Media Access Denied',
                description: 'Please enable camera and microphone permissions.',
            });
            return null;
        }
    };

    startMedia();

    return () => {
        localStream.current?.getTracks().forEach(track => track.stop());
    }
  }, [isVideoCall, toast]);


  useEffect(() => {
    if (!hasMediaPermission || !authUser?.uid || !otherUserId || !firestore || !chatId) {
        return;
    }

    let isCallActive = true;

    const setupCall = async () => {
        if (!localStream.current || !otherUserId) return;

        pc.current = new RTCPeerConnection(servers);
        
        const remoteMediaStream = new MediaStream();
        setRemoteStream(remoteMediaStream);
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteMediaStream;
        }

        localStream.current.getTracks().forEach(track => {
            pc.current?.addTrack(track, localStream.current!);
        });
        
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

        const callDocRef = doc(collection(firestore, 'calls'));
        const offerCandidates = collection(callDocRef, 'offerCandidates');
        const answerCandidates = collection(callDocRef, 'answerCandidates');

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

        const unsubscribeCallDoc = onSnapshot(callDocRef, (snapshot) => {
            if (!isCallActive) return;
            const data = snapshot.data();
            if (!pc.current?.currentRemoteDescription && data?.answer) {
                const answerDescription = new RTCSessionDescription(data.answer);
                pc.current?.setRemoteDescription(answerDescription);
            }
        });

        const unsubscribeAnswerCandidates = onSnapshot(answerCandidates, (snapshot) => {
            if (!isCallActive) return;
            snapshot.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    const candidate = new RTCIceCandidate(change.doc.data());
                    pc.current?.addIceCandidate(candidate);
                }
            });
        });

        return () => {
            unsubscribeCallDoc();
            unsubscribeAnswerCandidates();
        }
    };
    
    const answerCall = async () => {
        if (!localStream.current) return;
        const callIdFromParams = searchParams.get('callId');
        if (!callIdFromParams) return;
        setCallId(callIdFromParams);

        pc.current = new RTCPeerConnection(servers);

        const remoteMediaStream = new MediaStream();
        setRemoteStream(remoteMediaStream);
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteMediaStream;
        }

        localStream.current.getTracks().forEach(track => {
            pc.current?.addTrack(track, localStream.current!);
        });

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

        const callDocRef = doc(firestore, 'calls', callIdFromParams);
        const offerCandidates = collection(callDocRef, 'offerCandidates');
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

            const unsubscribeOfferCandidates = onSnapshot(offerCandidates, (snapshot) => {
                if (!isCallActive) return;
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        let data = change.doc.data();
                        pc.current?.addIceCandidate(new RTCIceCandidate(data));
                    }
                });
            });
            return () => unsubscribeOfferCandidates();
        }
    };
    
    let unsubscribe: (()=>void) | undefined;
    if (searchParams.get('caller') === 'true') {
        setupCall().then(cleanup => { unsubscribe = cleanup });
    } else {
        answerCall().then(cleanup => { unsubscribe = cleanup });
    }
    
    return () => {
        isCallActive = false;
        if (unsubscribe) unsubscribe();
        pc.current?.close();
        pc.current = null;
        if (callId && searchParams.get('caller') === 'true') {
            const callDocRef = doc(firestore, 'calls', callId);
            deleteDoc(callDocRef).catch(e => console.error("Error cleaning up call document:", e));
        }
    }
  }, [hasMediaPermission, authUser?.uid, otherUserId, firestore, chatId, searchParams]);

  const logCall = async (status: 'ended' | 'missed') => {
    if (!chatId || !authUser?.uid) return;
    const duration = callStartTime ? Math.round((new Date().getTime() - callStartTime.getTime()) / 1000) : 0;
    
    const messagesCol = collection(firestore, 'chats', chatId, 'messages');
    const callMessage: Omit<Message, 'id'> = {
      chatId,
      senderId: authUser.uid,
      text: status === 'ended' ? 'Call ended' : 'Missed call',
      timestamp: serverTimestamp() as Timestamp,
      type: 'call',
      call: {
        duration: status === 'ended' ? duration : 0,
        status: status,
      }
    };
    await addDoc(messagesCol, callMessage);
  }

  const handleHangUp = async () => {
    const wasConnected = !!pc.current?.currentRemoteDescription;
    pc.current?.close();
    
    if (wasConnected) {
        await logCall('ended');
    } else {
        await logCall('missed');
    }
    
    if (callId) {
        const callDocRef = doc(firestore, 'calls', callId);
        await deleteDoc(callDocRef);
    }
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
          <p className="text-lg text-gray-400">{isCallConnected ? 'Connected' : 'Calling...'}</p>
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

    