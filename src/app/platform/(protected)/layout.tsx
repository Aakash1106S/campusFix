import { redirect } from 'next/navigation';
import { getPlatformOwnerContext } from '@/lib/auth/platform-owner';
import { LogoutButton } from '@/components/shared/logout-button';

export const dynamic = 'force-dynamic';
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getPlatformOwnerContext();
  if (!ctx) redirect('/platform/login');
  return <div className="min-h-screen bg-[#F8FAFC]"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between p-4"><span className="font-semibold">CampusFix · Platform</span><LogoutButton variant="outline" redirectTo="/platform/login" /></div></header><main className="mx-auto max-w-6xl p-4 sm:p-8">{children}</main></div>;
}
