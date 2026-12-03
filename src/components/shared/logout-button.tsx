'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface LogoutButtonProps {
  variant?: 'outline' | 'ghost';
  className?: string;
  redirectTo?: string;
}

export function LogoutButton({
  variant = 'ghost',
  className,
  redirectTo = '/student/login',
}: LogoutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleLogout() {
    setErrorMessage(null);
    setLoading(true);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        setErrorMessage('Could not sign out. Please try again.');
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } catch (error) {
      console.error('Sign-out request failed:', error);
      setErrorMessage('A network error interrupted sign out. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant={variant}
        size="sm"
        onClick={handleLogout}
        disabled={loading}
        className={className}
      >
        <LogOut className="mr-1.5 h-4 w-4" />
        <span>{loading ? 'Signing out...' : 'Sign Out'}</span>
      </Button>
      {errorMessage && (
        <p role="alert" className="flex items-center gap-1 text-[11px] text-rose-600">
          <AlertCircle className="h-3 w-3" />
          {errorMessage}
        </p>
      )}
    </div>
  );
}
