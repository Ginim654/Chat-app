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
  phone: z.string().min(10, { message: 'Please enter a valid phone number, including country code.' }),
});

const otpFormSchema = z.object({
  otp: z.string().length(6, { message: 'OTP must be 6 digits.' }),
});

// Extend the window interface for the reCAPTCHA verifier and confirmation result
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
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement>(null);

  const phoneForm = useForm<z.infer<typeof phoneFormSchema>>({
    resolver: zodResolver(phoneFormSchema),
    defaultValues: { phone: '' },
  });

  const otpForm = useForm<z.infer<typeof otpFormSchema>>({
    resolver: zodResolver(otpFormSchema),
    defaultValues: { otp: '' },
  });

  // Setup reCAPTCHA verifier
  useEffect(() => {
    if (!auth || !recaptchaContainerRef.current) return;

    // Ensure the container is not re-initialized if a verifier already exists on the window.
    if (window.recaptchaVerifier) return;
    
    // Ensure the container is empty before creating a new verifier
    recaptchaContainerRef.current.innerHTML = '';
    
    const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
      size: 'invisible',
      callback: () => {
        // reCAPTCHA solved, allow phone submission
      },
      'expired-callback': () => {
        // Response expired. Ask user to solve reCAPTCHA again.
        toast({
          variant: 'destructive',
          title: 'reCAPTCHA Expired',
          description: 'Please try sending the OTP again.',
        });
      },
    });
    
    window.recaptchaVerifier = verifier;

    // It's important to render the verifier once.
    verifier.render().catch((error) => {
        console.error("reCAPTCHA render error:", error);
        toast({
            variant: "destructive",
            title: "Could not initialize reCAPTCHA",
            description: "Please refresh the page and try again.",
        });
    });
    
    // Cleanup on unmount
    return () => {
      // It's better to let Firebase manage the verifier's lifecycle tied to the auth instance.
      // Calling clear() can sometimes lead to issues if not managed carefully.
      // If you face issues with lingering verifiers, you can reinstate this.
      // window.recaptchaVerifier?.clear();
      // window.recaptchaVerifier = undefined;
    }
  }, [auth, toast]);


  async function onPhoneSubmit(values: z.infer<typeof phoneFormSchema>) {
    setIsLoading(true);
    const verifier = window.recaptchaVerifier;
    if (!verifier) {
        toast({
            variant: "destructive",
            title: 'Setup Incomplete',
            description: 'reCAPTCHA is not ready. Please wait a moment and try again.',
        });
        setIsLoading(false);
        return;
    }
    
    try {
      const result = await signInWithPhoneNumber(auth, values.phone, verifier);
      setConfirmationResult(result);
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
      // Don't clear the verifier here, Firebase recommends reusing it.
    } finally {
      setIsLoading(false);
    }
  }
  
  async function onOtpSubmit(values: z.infer<typeof otpFormSchema>) {
    setIsLoading(true);
    if (!confirmationResult) {
        toast({
            variant: "destructive",
            title: 'Verification Failed',
            description: "No pending phone verification. Please request a new OTP.",
        });
        setIsLoading(false);
        setConfirmationResult(null); // Reset to phone entry
        return;
    }

    try {
      const userCredential = await confirmationResult.confirm(values.otp);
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
      {/* This container is ESSENTIAL for the invisible reCAPTCHA */}
      <div ref={recaptchaContainerRef}></div>
      
      {!confirmationResult ? (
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
             <Button variant="link" size="sm" onClick={() => setConfirmationResult(null)} className="w-full">
                Use a different phone number
             </Button>
          </form>
        </Form>
      )}
    </>
  );
}
