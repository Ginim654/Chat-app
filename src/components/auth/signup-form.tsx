'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useAuth, useFirestore } from '@/firebase';
import { RecaptchaVerifier, signInWithPhoneNumber, type ConfirmationResult } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect, useRef } from 'react';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const phoneFormSchema = z.object({
  phone: z.string().min(10, { message: 'Please enter a valid phone number.' }),
});

const otpFormSchema = z.object({
  otp: z.string().length(6, { message: 'OTP must be 6 digits.' }),
});

// Extend the window interface to include our custom properties
declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
    confirmationResult?: ConfirmationResult;
  }
}

export function SignupForm() {
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [appVerifier, setAppVerifier] = useState<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement>(null);
  
  const phoneForm = useForm<z.infer<typeof phoneFormSchema>>({
    resolver: zodResolver(phoneFormSchema),
    defaultValues: {
      phone: '',
    },
  });

  const otpForm = useForm<z.infer<typeof otpFormSchema>>({
    resolver: zodResolver(otpFormSchema),
    defaultValues: {
      otp: '',
    },
  });

  useEffect(() => {
    // This effect ensures the reCAPTCHA is set up only once on the client-side
    // after the component has mounted and the container div exists.
    if (auth && recaptchaContainerRef.current && !appVerifier) {
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      setAppVerifier(verifier);
    }
  }, [auth, appVerifier]);


  async function onPhoneSubmit(values: z.infer<typeof phoneFormSchema>) {
    setIsLoading(true);
    if (!appVerifier) {
        toast({
            variant: "destructive",
            title: 'Setup Incomplete',
            description: 'reCAPTCHA is not ready. Please wait a moment and try again.',
        });
        setIsLoading(false);
        return;
    }
    
    try {
      const confirmationResult = await signInWithPhoneNumber(auth, values.phone, appVerifier);
      window.confirmationResult = confirmationResult;
      setOtpSent(true);
      toast({
        title: 'OTP Sent!',
        description: 'Please check your phone for the verification code.',
      });
    } catch (error: any) {
      console.error("Error sending OTP:", error);
      toast({
        variant: 'destructive',
        title: 'OTP Send Failed',
        description: error.message || 'Could not send verification code. Please check the phone number and try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }
  
  async function onOtpSubmit(values: z.infer<typeof otpFormSchema>) {
    setIsLoading(true);
    if (!window.confirmationResult) {
        toast({
            variant: "destructive",
            title: 'Verification Failed',
            description: "No pending phone verification. Please request a new OTP.",
        });
        setIsLoading(false);
        setOtpSent(false); // Reset to phone entry
        return;
    }

    try {
      const userCredential = await window.confirmationResult.confirm(values.otp);
      const user = userCredential.user;

      const userProfileData = {
        id: user.uid,
        username: user.phoneNumber, // Using phone number as username
        name: user.phoneNumber,
        email: null,
        phone: user.phoneNumber,
        createdAt: serverTimestamp(),
      };
      
      const userDocRef = doc(firestore, 'users', user.uid);
      
      setDoc(userDocRef, userProfileData).catch((error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: userDocRef.path,
              operation: 'create',
              requestResourceData: userProfileData
          }));
      });
      
      toast({
        title: "Sign Up Successful!",
        description: "You have successfully created an account.",
      });
      // onAuthStateChanged will handle the redirect
    } catch (error: any) {
       console.error("Error verifying OTP:", error);
      toast({
        variant: 'destructive',
        title: 'OTP Verification Failed',
        description: error.message || 'The OTP is incorrect. Please try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <div ref={recaptchaContainerRef}></div>
      {!otpSent ? (
        <Form {...phoneForm}>
          <form onSubmit={phoneForm.handleSubmit(onPhoneSubmit)} className="space-y-4">
            <FormField
              control={phoneForm.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number</FormLabel>
                  <FormControl>
                    <Input placeholder="+1 123 456 7890" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Sending OTP...' : 'Send OTP'}
            </Button>
          </form>
        </Form>
      ) : (
        <Form {...otpForm}>
          <form onSubmit={otpForm.handleSubmit(onOtpSubmit)} className="space-y-4">
            <FormField
              control={otpForm.control}
              name="otp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Enter OTP</FormLabel>
                  <FormControl>
                    <Input placeholder="123456" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Verifying...' : 'Verify OTP & Sign Up'}
            </Button>
             <Button variant="link" size="sm" onClick={() => setOtpSent(false)} className="w-full">
                Use a different phone number
             </Button>
          </form>
        </Form>
      )}
    </>
  );
}
