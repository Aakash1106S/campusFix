import { getPlatformOwnerContext } from '@/lib/auth/platform-owner';
import { PlatformApplicationList } from '@/components/admin/platform-application-list';
import { PlatformOrganisations } from '@/components/admin/platform-organisations';

export default async function PlatformDashboard() {
  const ctx = await getPlatformOwnerContext();
  if (!ctx) return null;
  const { data: applications, error } = await ctx.supabase.rpc('owner_list_organisation_applications');
  const { data: organisations, error: organisationError } = await ctx.supabase.rpc('owner_list_organisations');
  const { data: statistics } = await ctx.supabase.rpc('owner_dashboard_stats');
  const { data: events } = await ctx.supabase.rpc('owner_recent_security_events');
  const stats = statistics?.[0];
  return <div className="space-y-6"><div><p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Platform owner</p><h1 className="mt-1 text-3xl font-semibold text-[#090D1A]">Organisation applications</h1><p className="mt-2 text-sm text-slate-600">Review organisation applications and first administrator delivery.</p></div>
    {stats && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[
      ['Organisations',stats.total_organisations],['Active',stats.active_organisations],['Suspended',stats.suspended_organisations],['Pending applications',stats.pending_applications],['Approved applications',stats.approved_applications],['Rejected applications',stats.rejected_applications],['Memberships',stats.total_memberships],['Reports',stats.total_issues],
    ].map(([label,value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></div>)}</div>}
    {error ? <p>Applications are unavailable.</p> : <PlatformApplicationList applications={applications ?? []} />}
    {organisationError ? <p>Organisations are unavailable.</p> : <PlatformOrganisations organisations={organisations ?? []} />}
    <section className="space-y-3"><h2 className="text-xl font-semibold">Recent security events</h2>{!events?.length ? <p className="text-sm text-slate-500">No events recorded.</p> : <ul className="space-y-2">{events.map((event, index) => <li key={`${event.created_at}-${index}`} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">{event.event} · {new Date(event.created_at).toLocaleString('en-IN')} {event.reason ? `· ${event.reason}` : ''}</li>)}</ul>}</section>
  </div>;
}
