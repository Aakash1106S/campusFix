import Link from 'next/link';
import { PlatformLoginForm } from '@/components/auth/platform-login-form';

export default function PlatformLoginPage() {
  return <main className="min-h-screen bg-[#F8FAFC] px-4 py-12"><div className="mx-auto max-w-md space-y-6"><Link href="/" className="text-sm text-blue-700">← CampusFix home</Link><h1 className="text-3xl font-semibold text-[#090D1A]">Platform owner sign in</h1><PlatformLoginForm /></div></main>;
}
