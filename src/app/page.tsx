import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ClipboardCheck,
  Droplets,
  Lightbulb,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Network,
  ShieldCheck,
  Sparkles,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { STANDARD_CATEGORY_CODES } from '@/types/app.types';

const categoryLabels: Record<(typeof STANDARD_CATEGORY_CODES)[number], string> = {
  ELECTRICAL: 'Electrical',
  PLUMBING: 'Plumbing',
  NETWORK: 'Network & Wi-Fi',
  CLASSROOM_EQUIPMENT: 'Classroom equipment',
  FURNITURE: 'Furniture',
  SANITATION: 'Sanitation',
  WATER_SUPPLY: 'Water supply',
  OTHER: 'Other campus issues',
};

const categories = STANDARD_CATEGORY_CODES.map((code) => categoryLabels[code]);

const steps = [
  {
    number: '01',
    title: 'Tell us what needs attention',
    description:
      'Share the details, select a category and pinpoint the place. Add photos when they help explain the issue.',
    icon: MessageCircle,
  },
  {
    number: '02',
    title: 'Follow every update',
    description:
      'Your report gets a unique ticket. Track its status and see the updates shared by campus administrators.',
    icon: ClipboardCheck,
  },
  {
    number: '03',
    title: 'See the work through',
    description:
      'Administrators coordinate the response, document the resolution and let you know when the issue is addressed.',
    icon: Wrench,
  },
];

const principles = [
  {
    title: 'A clear place to start',
    description:
      'One straightforward way to report the everyday infrastructure issues that affect campus life.',
    icon: Lightbulb,
  },
  {
    title: 'Updates that stay connected',
    description:
      'A ticket keeps the report, its status and its public updates together from start to finish.',
    icon: Network,
  },
  {
    title: 'Private by design',
    description:
      'Issue photos are stored privately and made available only through secure, time-limited links.',
    icon: LockKeyhole,
  },
];

const faqs = [
  {
    question: 'Who can submit a campus report?',
    answer:
      'Students with an active, verified CampusFix account can submit and track their own reports.',
  },
  {
    question: 'What happens after I submit?',
    answer:
      'CampusFix creates a ticket and adds it to the administrator review queue. Administrators decide how to categorize, prioritize and assign the work.',
  },
  {
    question: 'Can I follow progress?',
    answer:
      'Yes. Sign in to view your report history, current statuses, shared updates and resolution notes.',
  },
  {
    question: 'Are uploaded photos public?',
    answer:
      'No. Issue attachments are kept in private storage and are shown through signed links with a limited lifetime.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-hidden bg-civic-canvas">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-[82px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="group inline-flex items-center gap-3 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 transition-colors group-hover:bg-white/15">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[19px] font-medium tracking-[-0.04em]">CampusFix</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-9 md:flex">
            <a className="text-sm text-white/70 transition-colors hover:text-white" href="#portals">
              Portals
            </a>
            <a className="text-sm text-white/70 transition-colors hover:text-white" href="#how-it-works">
              How it works
            </a>
            <a className="text-sm text-white/70 transition-colors hover:text-white" href="#services">
              Campus services
            </a>
            <a className="text-sm text-white/70 transition-colors hover:text-white" href="#faq">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/student/login"
              className="whitespace-nowrap rounded-full px-2 py-2 text-xs font-medium text-white/80 transition-colors hover:text-white sm:px-4 sm:text-sm"
            >
              Log in
            </Link>
            <Link
              href="/student/register"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-xs font-medium text-civic-heavy transition-all hover:bg-blue-50 hover:shadow-lg sm:gap-2 sm:px-5 sm:text-sm"
            >
              <span className="sm:hidden">Report</span>
              <span className="hidden sm:inline">Report an issue</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative isolate min-h-[720px] overflow-hidden bg-[#0f2f63] text-white sm:min-h-[780px]">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_12%,rgba(87,144,230,0.28),transparent_38%),radial-gradient(ellipse_at_0%_90%,rgba(11,110,151,0.32),transparent_45%)]" />
          <div className="absolute -right-36 top-36 -z-10 h-[520px] w-[520px] rounded-full border border-white/[0.08] sm:right-[-2%] sm:top-32" />
          <div className="absolute -right-20 top-52 -z-10 h-[360px] w-[360px] rounded-full border border-white/[0.08]" />

          <div className="mx-auto grid min-h-[720px] max-w-7xl items-center gap-12 px-5 pb-20 pt-32 sm:min-h-[780px] sm:px-8 lg:grid-cols-[1.12fr_0.88fr] lg:gap-8 lg:pb-24 lg:pt-28">
            <div className="reveal-up max-w-3xl">
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-2 text-xs font-medium tracking-wide text-blue-100 backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-[#8cb5ff]" />
                A better campus, one fix at a time
              </div>
              <h1 className="max-w-3xl text-[clamp(3.1rem,7.3vw,6.6rem)] font-medium leading-[0.98] tracking-[-0.075em]">
                Make room
                <br />
                for a better
                <br />
                <span className="text-[#9ec2ff]">campus.</span>
              </h1>
              <p className="mt-7 max-w-xl text-base leading-7 text-blue-100/75 sm:text-lg sm:leading-8">
                Report the things that need fixing. Stay in the loop as campus teams review,
                assign and resolve each issue.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/student/register"
                  className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-white px-6 text-sm font-medium text-civic-heavy transition-all hover:-translate-y-0.5 hover:bg-blue-50 hover:shadow-xl"
                >
                  Report an issue
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/20 px-6 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  Explore CampusFix
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
              <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs text-blue-100/75">
                <span className="inline-flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#9ec2ff]" aria-hidden="true" />
                  Student-first reporting
                </span>
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#9ec2ff]" aria-hidden="true" />
                  Private photo storage
                </span>
              </div>
            </div>

            <div className="reveal-up reveal-delay-2 relative mx-auto w-full max-w-[500px] lg:ml-auto">
              <div className="absolute -inset-8 rounded-[36px] bg-[#5790e6]/10 blur-2xl" />
              <div className="relative rounded-[30px] border border-white/15 bg-white/[0.08] p-3 shadow-[0_35px_90px_-40px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:p-4">
                <div className="rounded-[22px] bg-[#f7f8fb] p-5 text-civic-heavy sm:p-7">
                  <div className="flex items-center justify-between gap-4 border-b border-[#e6e8ec] pb-5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e7efff] text-[#2563c9]">
                        <MapPin className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-xs text-[#717784]">Your campus, connected</p>
                        <p className="mt-0.5 text-sm font-medium">From report to resolution</p>
                      </div>
                    </div>
                    <Sparkles className="h-4 w-4 text-[#5790e6]" aria-hidden="true" />
                  </div>

                  <div className="space-y-0 py-5">
                    {[
                      ['01', 'Report an issue', 'Add a description, category and location'],
                      ['02', 'Administrator review', 'The right team is assigned to follow up'],
                      ['03', 'Progress & resolution', 'Updates and outcome stay with your ticket'],
                    ].map(([number, title, description], index) => (
                      <div className="relative flex gap-4 pb-5 last:pb-0" key={number}>
                        {index < 2 && (
                          <span className="absolute left-[17px] top-9 h-[calc(100%-22px)] w-px bg-[#dbe4f3]" />
                        )}
                        <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#dbe4f3] bg-white text-[11px] font-medium text-[#2563c9]">
                          {number}
                        </span>
                        <div className="pt-0.5">
                          <p className="text-sm font-medium">{title}</p>
                          <p className="mt-1 text-xs leading-5 text-[#717784]">{description}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl bg-[#edf3ff] px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#0f2f63]">
                      <span className="h-2 w-2 rounded-full bg-[#5790e6]" />
                      Clear updates at every step
                    </div>
                    <p className="mt-1.5 pl-4 text-xs leading-5 text-[#536783]">
                      Your reports remain visible in one place, whenever you need them.
                    </p>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-5 -left-5 hidden items-center gap-2 rounded-2xl border border-white/20 bg-[#173b71]/90 px-4 py-3 text-xs text-white shadow-xl backdrop-blur md:flex">
                <LockKeyhole className="h-4 w-4 text-[#a8c8ff]" aria-hidden="true" />
                Private by design
              </div>
            </div>
          </div>

          <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        </section>

        <section id="portals" className="scroll-mt-20 bg-white py-14 sm:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="mb-7 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#2563c9]">
                Choose your portal
              </p>
              <h2 className="mt-3 text-3xl font-medium tracking-[-0.05em] text-[#0f2f63] sm:text-4xl">
                The right tools for your role.
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <article className="flex flex-col justify-between gap-6 rounded-[24px] border border-[#dbe5f5] bg-[#f7faff] p-6 sm:flex-row sm:items-center sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e7efff] text-[#2563c9]">
                    <UsersRound className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-[#0f2f63]">Student Portal</h3>
                    <p className="mt-1 max-w-md text-sm leading-6 text-[#64748b]">
                      Submit complaints, track campus issues and receive updates.
                    </p>
                    <Link
                      href="/student/register"
                      className="mt-3 inline-flex text-sm font-medium text-[#2563c9] hover:underline"
                    >
                      Create a student account
                    </Link>
                  </div>
                </div>
                <Link
                  href="/student/login"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
                >
                  Student sign in
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </article>

              <article className="flex flex-col justify-between gap-6 rounded-[24px] border border-[#172d4d] bg-[#0f2f63] p-6 text-white sm:flex-row sm:items-center sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#a8c8ff] ring-1 ring-white/10">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">Administrator Portal</h3>
                    <p className="mt-1 max-w-md text-sm leading-6 text-blue-100/75">
                      Manage complaints, users and campus operations. Access is limited to authorized administrators.
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/login"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-white/20 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Administrator sign in
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </article>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-20 bg-white py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-8 md:grid-cols-[0.9fr_1.1fr] md:items-end">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#2563c9]">
                  A simpler process
                </p>
                <h2 className="mt-4 max-w-xl text-4xl font-medium leading-[1.06] tracking-[-0.06em] text-[#0f2f63] sm:text-5xl">
                  Good campus care starts with being heard.
                </h2>
              </div>
              <p className="max-w-xl text-base leading-7 text-[#717784] md:justify-self-end">
                CampusFix brings the report and the response into one clear experience, so
                students know where things stand and administrators can keep work moving.
              </p>
            </div>

            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {steps.map(({ number, title, description, icon: Icon }) => (
                <article
                  key={number}
                  className="group rounded-[24px] border border-[#e6e8ec] bg-[#fafbfc] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#d3e1f8] hover:bg-white hover:shadow-[0_18px_40px_-28px_rgba(15,47,99,0.32)] sm:p-7"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium tracking-[0.16em] text-[#9aa1ad]">
                      {number}
                    </span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eaf1ff] text-[#2563c9] transition-colors group-hover:bg-[#2563c9] group-hover:text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-8 text-xl font-medium tracking-[-0.04em] text-[#0f2f63]">
                    {title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-[#717784]">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="services" className="scroll-mt-20 bg-[#f4f4f4] py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.82fr_1.18fr] lg:items-center">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#2563c9]">
                Campus services
              </p>
              <h2 className="mt-4 text-4xl font-medium leading-[1.06] tracking-[-0.06em] text-[#0f2f63] sm:text-5xl">
                The little things matter. So does fixing them.
              </h2>
              <p className="mt-5 max-w-lg text-base leading-7 text-[#717784]">
                From a faulty light to a classroom that needs attention, report the issue in
                the category that fits and add the location details your campus supports.
              </p>
              <Link
                href="/student/register"
                className="group mt-7 inline-flex items-center gap-2 text-sm font-medium text-[#2563c9]"
              >
                Start a report
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {categories.map((category, index) => {
                const icons = [Lightbulb, Droplets, Network, ClipboardCheck, Building2, Sparkles, Droplets, Wrench];
                const Icon = icons[index] ?? Wrench;
                return (
                  <div
                    key={category}
                    className="flex min-h-[132px] flex-col justify-between rounded-[22px] border border-[#e6e8ec] bg-white p-4 transition-transform duration-200 hover:-translate-y-1 sm:p-5"
                  >
                    <Icon className="h-5 w-5 text-[#2563c9]" aria-hidden="true" />
                    <span className="text-sm font-medium leading-5 text-[#0f2f63]">
                      {category}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="bg-white py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#2563c9]">
                Built for trust
              </p>
              <h2 className="mt-4 text-4xl font-medium leading-[1.06] tracking-[-0.06em] text-[#0f2f63] sm:text-5xl">
                Better visibility. A more thoughtful response.
              </h2>
            </div>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {principles.map(({ title, description, icon: Icon }) => (
                <article key={title} className="border-t border-[#e6e8ec] pt-5">
                  <Icon className="h-5 w-5 text-[#2563c9]" aria-hidden="true" />
                  <h3 className="mt-5 text-lg font-medium tracking-[-0.03em] text-[#0f2f63]">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#717784]">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-20 bg-[#f4f4f4] py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#2563c9]">
                Helpful to know
              </p>
              <h2 className="mt-4 text-4xl font-medium leading-[1.06] tracking-[-0.06em] text-[#0f2f63] sm:text-5xl">
                A few answers before you begin.
              </h2>
            </div>
            <div className="divide-y divide-[#e1e4e9]">
              {faqs.map((faq) => (
                <details key={faq.question} className="group py-5 first:pt-0">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium text-[#0f2f63] marker:hidden [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#d9dfe8] text-[#2563c9] transition-transform group-open:rotate-45">
                      <span aria-hidden="true" className="text-lg leading-none">+</span>
                    </span>
                  </summary>
                  <p className="max-w-2xl pt-3 pr-10 text-sm leading-6 text-[#717784]">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#0f2f63] px-5 py-16 text-white sm:px-8 sm:py-20">
          <div className="mx-auto flex max-w-7xl flex-col gap-8 md:flex-row md:flex-wrap md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9ec2ff]">
                Your campus. Better connected.
              </p>
              <h2 className="mt-4 text-4xl font-medium leading-[1.04] tracking-[-0.06em] sm:text-5xl">
                See something that needs attention?
              </h2>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap md:max-w-[500px] md:justify-end">
              <Link
                href="/student/register"
                className="group inline-flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-full bg-white px-6 text-sm font-medium text-[#0f2f63] transition-all hover:-translate-y-0.5 hover:bg-blue-50"
              >
                Create a student account
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
              <Link
                href="/admin/login"
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full border border-white/35 px-6 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Administrator sign in
              </Link>
              <Link
                href="/register-organisation"
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full border border-white/35 px-6 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Register your organisation
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0b2854] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-medium tracking-[-0.04em]">CampusFix</span>
          </Link>
          <p className="text-xs text-white/55">Report it. Track it. Fix it.</p>
          <div className="flex items-center gap-5 text-xs text-white/65">
            <Link href="/student/login" className="transition-colors hover:text-white">Student sign in</Link>
            <Link href="/admin/login" className="transition-colors hover:text-white">Administrator sign in</Link>
            <Link href="/register-organisation" className="transition-colors hover:text-white">Register your organisation</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
