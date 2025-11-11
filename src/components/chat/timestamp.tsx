"use client";

import { useState, useEffect } from 'react';
import { format } from 'date-fns';

interface ClientTimestampProps {
  timestamp: Date | string;
}

export function ClientTimestamp({ timestamp }: ClientTimestampProps) {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  return isClient ? format(new Date(timestamp), 'p') : null;
}
