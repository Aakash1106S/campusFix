# 🚀 CampusFix

> The multi-organisation SaaS cutover is under development and is not ready for
> deployment or public onboarding. See the [current checkpoint](docs/COMBINED_PHASE3_PHASE4_CHECKPOINT.md)
> for implemented workflows, local test results, and outstanding security work.

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0F172A,50:2563EB,100:06B6D4&height=220&section=header&text=CampusFix&fontSize=65&fontColor=ffffff&fontAlignY=38&desc=Report%20it.%20Track%20it.%20Resolve%20it.&descAlignY=60&descSize=18" width="100%" />

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=21&duration=3000&pause=1000&color=38BDF8&center=true&vCenter=true&width=650&lines=Smart+Campus+Maintenance+Platform;AI-Powered+Issue+Classification;Transparent+Issue+Resolution;Building+Smarter+Campuses" alt="Typing SVG" />

<br/>

![Hackathon](https://img.shields.io/badge/SolveX-Hackathon%202026-blueviolet?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Testing%20Phase-yellow?style=for-the-badge)
![Team](https://img.shields.io/badge/Team-2%20Members-blue?style=for-the-badge)

**Real users. Real problems. Working solutions.**

</div>

---

## 🌟 About CampusFix

**CampusFix** is an intelligent, web-based campus issue reporting and resolution platform designed to transform how educational institutions manage infrastructure and maintenance problems.

From broken classroom equipment to electrical faults, water supply issues, and unreliable Wi-Fi, CampusFix lets students report issues and administrators coordinate maintenance through one platform. Maintenance assignments are records, not separate login roles.

We aim to replace fragmented complaint systems with a transparent, accountable, and AI-assisted maintenance workflow.

---

## 💡 The Problem

Traditional campus maintenance reporting often depends on:

- 📩 Informal messaging groups.
- 🗣️ Verbal complaints.
- 📋 Disconnected reporting channels.
- ❌ No centralized complaint tracking.
- ⏳ Delayed issue assignment and resolution.

The result? Untracked complaints, duplicate reports, communication gaps, and limited accountability.

## ⚡ Our Solution

CampusFix introduces a centralized system where every reported problem becomes a trackable issue with an assigned priority, responsible person, and resolution history.

---

## ✨ Key Features

<table>
<tr>
<td width="50%">

### 🎓 Student Portal
- Secure authentication
- Report campus issues
- Upload photographs
- Specify campus locations
- Track complaint status
- View resolution history

</td>
<td width="50%">

### 🛠️ Admin Dashboard
- Manage incoming complaints
- Assign maintenance personnel
- Prioritize urgent problems
- Identify duplicate reports
- Monitor issue resolution
- View analytics

</td>
</tr>
<tr>
<td width="50%">

### 🧑‍💼 Administrative Operations
- Review assigned work
- Update issue status
- Add resolution notes
- Upload completion evidence
- Track resolution history

</td>
<td width="50%">

### 🤖 AI Intelligence
- Automatic category suggestions
- Priority recommendations
- Similar issue identification
- Duplicate complaint detection
- Intelligent issue grouping

</td>
</tr>
</table>

---

## 🧠 How It Works

```mermaid
flowchart TD
    A["🎓 Student Reports Issue"] --> B["📝 Issue Registration"]
    B --> C["🤖 AI Classification"]
    C --> D["🔍 Duplicate Detection"]
    D --> E["🛠️ Admin Review"]
    E --> F["🧑‍💼 Administrative Assignment"]
    F --> G["⚙️ Work In Progress"]
    G --> H["✅ Issue Resolved"]
    H --> I["📊 Dashboard Updated"]
```

---

## 🏗️ Technology Stack

<div align="center">

| Layer | Technology |
|---|---|
| Frontend | Next.js + TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Backend | Next.js server components and route handlers |
| Database | Supabase PostgreSQL |
| Auth | Supabase Auth |
| AI | Google Gemini API |
| Private Image Storage | Supabase Storage |
| Testing | Vitest |
| Deployment | Netlify |

</div>

---

## 📂 Project Structure

```text
CampusFix/
├── src/
│   ├── app/
│   ├── components/
│   └── lib/
├── supabase/
│   ├── migrations/
│   └── diagnostics/
├── scripts/
├── tests/
├── docs/
├── .gitignore
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js (LTS)
- npm
- Git
- Supabase project

### 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
cd CampusFix
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and provide project-specific values.

Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` through `NEXT_PUBLIC_*`.

### 3. Database Configuration

Configure your Supabase project and apply migrations through the approved Supabase migration workflow.

The recovery migration is intended for an already partially initialized database and must be reviewed and tested in isolation before use.

For database verification, use the appropriate diagnostic scripts after reviewing their requirements.

### 4. Run the Application

```bash
npm run dev
```

Open the local URL displayed by Next.js.

---

## 📊 Expected Impact

| Goal | Intended Impact |
|---|---|
| Centralized reporting | Fewer fragmented complaints |
| Issue tracking | Better transparency |
| Smart categorization | Easier complaint management |
| Duplicate detection | Less redundant work |
| Maintenance analytics | Better decision-making |

*Impact will be evaluated through real-user testing.*

---

## 🧪 Quality & Testing

CampusFix is undergoing validation through:

- API and integration testing.
- Authentication and role-based access testing.
- Issue lifecycle testing.
- AI classification evaluation.
- Duplicate detection testing.
- Responsive UI testing.
- Deployment and performance monitoring.

---

## 🏆 SolveX Hackathon 2026

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=0,2,4&height=100&section=header&text=Kalvium%20BuildReal&fontSize=30&fontColor=ffffff" width="100%"/>

**Real users. Real problems. Working solutions.**

Built with ❤️ by a two-member team at Kalvium.

</div>

---

## 👥 Team

**CampusFix – Two-member development team**

Building technology that makes everyday campus life better.

---

## 📌 Project Status

🧪 **Currently in the testing phase.**

CampusFix is undergoing functional testing, integration validation, UI refinement, and deployment verification to ensure a reliable and production-ready campus maintenance platform.

Our mission is to deliver a tested, dependable solution that addresses real-world campus problems.

---

<div align="center">

### 🌍 Building Smarter Campuses, One Issue at a Time.

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:06B6D4,50:2563EB,100:0F172A&height=120&section=footer" width="100%"/>

**Last Updated: December 2, 2026**

</div>
