import { TenantInvitationAcceptance } from '@/components/auth/tenant-invitation-acceptance';

export default function InvitationPage() {
  return <main className="min-h-screen bg-[#F8FAFC] px-4 py-12"><div className="mx-auto max-w-xl space-y-6"><h1 className="text-3xl font-semibold text-[#090D1A]">Administrator invitation</h1><TenantInvitationAcceptance /></div></main>;
}
