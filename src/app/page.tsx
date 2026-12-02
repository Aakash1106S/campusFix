import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { TicketNumber } from '@/components/shared/ticket-number';
import {
  Shield,
  Zap,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
  Layers,
  Wrench,
  Users2,
  Lock,
  Building2,
} from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-civic-canvas">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 w-full border-b border-civic-border bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-blue text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-civic-heavy">
              CampusFix
            </span>
            <span className="hidden rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-800 border border-cyan-200 sm:inline-block">
              SaaS v1.0
            </span>
          </div>

          <nav className="hidden items-center gap-8 md:flex">
            <a
              href="#workflow"
              className="text-sm font-medium text-civic-subtle hover:text-civic-heavy transition-colors"
            >
              Workflow
            </a>
            <a
              href="#features"
              className="text-sm font-medium text-civic-subtle hover:text-civic-heavy transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#security"
              className="text-sm font-medium text-civic-subtle hover:text-civic-heavy transition-colors"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="outline" size="sm">
                Log In
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">
                Register
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden py-16 sm:py-24 lg:py-28">
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />

          <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50/80 px-4 py-1.5 text-xs font-semibold text-cyan-800 shadow-sm mb-8">
              <Sparkles className="h-3.5 w-3.5 text-cyan-600" />
              <span>Report it. Track it. Fix it.</span>
              <span className="text-cyan-400">•</span>
              <span className="text-civic-subtle">Two-Role Institutional SaaS</span>
            </div>

            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight text-civic-heavy sm:text-5xl lg:text-6xl">
              A Better Campus Starts With Every{' '}
              <span className="text-civic-blue">Issue Fixed.</span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-lg text-civic-subtle">
              Empower students to report infrastructure defects with location precision and private photos. 
              Accelerate facilities resolution with AI-assisted triage, verified evidence, and accountable administrative workflows.
            </p>

            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link href="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto gap-2">
                  <Zap className="h-4 w-4" />
                  Report an Issue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto gap-2">
                  <Shield className="h-4 w-4 text-civic-cyan" />
                  Admin Command Center
                </Button>
              </Link>
            </div>

            {/* Micro Trust Indicators */}
            <div className="mt-12 flex flex-wrap items-center justify-center gap-8 text-xs font-medium text-civic-subtle">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Zero Student App Install Required</span>
              </div>
              <div className="flex items-center gap-2">
                <Users2 className="h-4 w-4 text-civic-blue" />
                <span>Strict Student & Admin Roles</span>
              </div>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-civic-cyan" />
                <span>Private Infrastructure Storage</span>
              </div>
            </div>

            {/* Live Telemetry Card Preview */}
            <div className="mt-14 mx-auto max-w-4xl text-left">
              <Card className="border-civic-border shadow-xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-civic-border bg-slate-50 px-5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-rose-500 inline-block" />
                    <span className="h-3 w-3 rounded-full bg-amber-400 inline-block" />
                    <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" />
                    <span className="ml-2 font-mono text-xs text-civic-subtle">
                      CAMPUSFIX // ACTIVE WORK ORDER DISPATCH
                    </span>
                  </div>
                  <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    SLA: On Target
                  </span>
                </div>

                <CardContent className="p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <TicketNumber value="CF-2026-1042" />
                        <StatusBadge status="IN_PROGRESS" />
                        <PriorityBadge priority="HIGH" />
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-civic-heavy">
                        AC Cooling Failure in Turing Engineering Lab 308
                      </h2>
                      <p className="mt-1 text-sm text-civic-subtle">
                        North Quad • Building B • Floor 3 • Server Pod B
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-4 border border-slate-200 shrink-0">
                      <p className="text-xs font-semibold text-civic-subtle uppercase tracking-wider">
                        Assigned Unit
                      </p>
                      <p className="text-sm font-bold text-civic-heavy mt-0.5">
                        HVAC Maintenance Division
                      </p>
                      <p className="text-xs text-civic-blue mt-1">
                        Dispatch: Rajesh Kumar
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 rounded-lg bg-cyan-50/50 p-3.5 border border-cyan-100 flex items-start gap-3">
                    <Sparkles className="h-4 w-4 text-cyan-600 mt-0.5 shrink-0" />
                    <p className="text-xs text-cyan-900 leading-relaxed">
                      <strong className="font-semibold">AI Triage Advisory:</strong> High priority assigned due to ambient room temperature risk to server racks. Suggested category: Electrical / HVAC.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* 4-Stage Operational Workflow */}
        <section id="workflow" className="py-20 bg-white border-y border-civic-border">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto">
              <h2 className="text-xs font-bold uppercase tracking-wider text-civic-blue">
                Structured Lifecycle
              </h2>
              <p className="mt-2 text-3xl font-bold tracking-tight text-civic-heavy sm:text-4xl">
                From Broken to Resolved in 4 Clean Stages
              </p>
              <p className="mt-3 text-base text-civic-subtle">
                A transparent, accountable workflow that eliminates lost complaints and informal messages.
              </p>
            </div>

            <div className="mt-16 grid grid-cols-1 gap-8 md:grid-cols-4">
              {/* Step 1 */}
              <div className="relative rounded-xl border border-civic-border p-6 bg-slate-50">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-blue text-white font-bold">
                  1
                </div>
                <h3 className="mt-4 text-base font-bold text-civic-heavy">
                  Student Reports
                </h3>
                <p className="mt-2 text-sm text-civic-subtle leading-relaxed">
                  Student submits title, description, cascading campus location, and private damage photos.
                </p>
              </div>

              {/* Step 2 */}
              <div className="relative rounded-xl border border-civic-border p-6 bg-slate-50">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-600 text-white font-bold">
                  2
                </div>
                <h3 className="mt-4 text-base font-bold text-civic-heavy">
                  Ticket & AI Triage
                </h3>
                <p className="mt-2 text-sm text-civic-subtle leading-relaxed">
                  System generates unique ticket (CF-YYYY-XXXX). Gemini evaluates hazard severity, category, and duplicate risk.
                </p>
              </div>

              {/* Step 3 */}
              <div className="relative rounded-xl border border-civic-border p-6 bg-slate-50">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-white font-bold">
                  3
                </div>
                <h3 className="mt-4 text-base font-bold text-civic-heavy">
                  Admin Dispatch
                </h3>
                <p className="mt-2 text-sm text-civic-subtle leading-relaxed">
                  Administrator reviews recommendations, sets status to Acknowledged, and dispatches to maintenance department.
                </p>
              </div>

              {/* Step 4 */}
              <div className="relative rounded-xl border border-civic-border p-6 bg-slate-50">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold">
                  4
                </div>
                <h3 className="mt-4 text-base font-bold text-civic-heavy">
                  Resolution Verified
                </h3>
                <p className="mt-2 text-sm text-civic-subtle leading-relaxed">
                  Work is completed with resolution notes and evidence photo. Student is notified and can reopen if issue recurs.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Highlights Grid */}
        <section id="features" className="py-20 bg-civic-canvas">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto">
              <h2 className="text-xs font-bold uppercase tracking-wider text-civic-cyan">
                Institutional Capabilities
              </h2>
              <p className="mt-2 text-3xl font-bold tracking-tight text-civic-heavy sm:text-4xl">
                Engineered for High-Density Campuses
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <Card>
                <CardHeader>
                  <Layers className="h-6 w-6 text-civic-blue" />
                  <CardTitle className="text-base mt-2">8 Standard Categories</CardTitle>
                  <CardDescription>
                    Electrical, Plumbing, Network, Classroom Equipment, Furniture, Sanitation, Water Supply, and Other.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <Users2 className="h-6 w-6 text-cyan-600" />
                  <CardTitle className="text-base mt-2">Strict Two-Role System</CardTitle>
                  <CardDescription>
                    Explicit boundaries for Student reporters and Admin managers. No confusing technician logins or role bloat.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <Lock className="h-6 w-6 text-emerald-600" />
                  <CardTitle className="text-base mt-2">Private Photo Storage</CardTitle>
                  <CardDescription>
                    Encrypted Supabase Storage buckets served exclusively via short-lived signed URLs. No public leaks.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <Sparkles className="h-6 w-6 text-amber-500" />
                  <CardTitle className="text-base mt-2">Advisory Server-Side AI</CardTitle>
                  <CardDescription>
                    Powered by Google Gemini for summaries and duplicate clustering. Always reviewable and overridable by humans.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <Wrench className="h-6 w-6 text-slate-700" />
                  <CardTitle className="text-base mt-2">Accountable Assignments</CardTitle>
                  <CardDescription>
                    Dispatch to maintenance divisions or named field persons with automatic chronological audit logging.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <Clock className="h-6 w-6 text-rose-600" />
                  <CardTitle className="text-base mt-2">Eligible Reopen Protection</CardTitle>
                  <CardDescription>
                    Students have a 7-day window to contest inadequate repairs, ensuring physical campus quality standards.
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-civic-border bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-civic-blue text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <span className="font-bold text-civic-heavy">CampusFix</span>
            <span className="text-xs text-civic-subtle ml-2">
              • Report it. Track it. Fix it.
            </span>
          </div>

          <p className="text-xs text-civic-subtle">
            Production-Ready Smart Campus Infrastructure Platform.
          </p>
        </div>
      </footer>
    </div>
  );
}
