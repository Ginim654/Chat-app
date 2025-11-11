"use client";

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import type { Timestamp } from 'firebase/firestore';

interface ClientTimestampProps {
  timestamp: Timestamp | Date | string;
}

export function ClientTimestamp({ timestamp }: ClientTimestampProps) {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);
  
  const getDate = () => {
    if (!timestamp) return new Date();
    if (typeof timestamp === 'string' || timestamp instanceof Date) {
      return new Date(timestamp);
    }
    // It's a Firestore Timestamp
    return timestamp.toDate();
  }

  return isClient ? format(getDate(), 'p') : null;
}
