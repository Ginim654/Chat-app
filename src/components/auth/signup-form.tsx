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
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useState, useRef, useEffect } from 'react';

const phoneFormSchema = z.object({
  phone: z.string().min(10, { message: 'Please enter a valid phone number.' }),
});

const otpFormSchema = z.object({
  otp: z.string().min(6, { message: 'OTP must be 6 digits.' }),
});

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
  const recaptchaWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!auth || !recaptchaWrapperRef.current) return;

    if (!window.recaptchaVerifier) {
      // Ensure the container is empty before creating a new verifier
      recaptchaWrapperRef.current.innerHTML = '';
      const verifier = new RecaptchaVerifier(auth, recaptchaWrapperRef.current, {
        'size': 'invisible',
        'callback': (response: any) => {
          // reCAPTCHA solved, you can proceed with phone sign-in.
        },
        'expired-callback': () => {
          // Response expired. Ask user to solve reCAPTCHA again.
        }
      });
      window.recaptchaVerifier = verifier;
    }
  }, [auth]);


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

  async function onPhoneSubmit(values: z.infer<typeof phoneFormSchema>) {
    setIsLoading(true);
    
    const appVerifier = window.recaptchaVerifier;
    if (!appVerifier) {
        toast({
            variant: "destructive",
            title: "reCAPTCHA not initialized",
            description: "Please wait a moment and try again.",
        });
        setIsLoading(false);
        return;
    }

    try {
      const confirmationResult = await signInWithPhoneNumber(auth, values.phone, appVerifier);
      window.confirmationResult = confirmationResult;
      setOtpSent(true);
      toast({
        title: "OTP Sent",
        description: `An OTP has been sent to ${values.phone}.`,
      });
    } catch (error: any) {
      console.error("Phone sign-in error:", error);
      toast({
        variant: 'destructive',
        title: 'Sign Up Failed',
        description: error.message || 'Could not send OTP. Please check the phone number and try again.',
      });
       // Reset reCAPTCHA to allow retries
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.render().then((widgetId) => {
            if(window.grecaptcha){
                window.grecaptcha.reset(widgetId);
            }
        });
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function onOtpSubmit(values: z.infer<typeof otpFormSchema>) {
    const confirmationResult = window.confirmationResult;
    if (!confirmationResult) {
        toast({
            variant: "destructive",
            title: "Verification session expired",
            description: "Please request a new OTP.",
        });
        setIsLoading(false);
        setOtpSent(false); // Go back to phone number entry
        return;
    }

    setIsLoading(true);
    try {
      const userCredential = await confirmationResult.confirm(values.otp);
      const user = userCredential.user;

      // Create a user profile in Firestore
      await setDoc(doc(firestore, 'users', user.uid), {
        id: user.uid,
        username: user.phoneNumber, // Use phone number as initial username
        name: user.phoneNumber || 'New User', // Use phone number as initial name
        email: user.email, 
        phone: user.phoneNumber,
        createdAt: serverTimestamp(),
      });

      toast({
        title: "Sign Up Successful!",
        description: "You have successfully signed up and are being logged in.",
      });
      // The onAuthStateChanged listener in the provider will handle the redirect/UI update
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'OTP Verification Failed',
        description: error.message || 'The OTP was incorrect. Please try again.',
      });
    } finally {
        setIsLoading(false);
    }
  }

  return (
    <div>
        {/* This div is the anchor for the invisible reCAPTCHA */}
        <div ref={recaptchaWrapperRef}></div>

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
                {isLoading ? 'Verifying...' : 'Verify & Sign Up'}
                </Button>
            </form>
            </Form>
        )}
    </div>
  );
}
    