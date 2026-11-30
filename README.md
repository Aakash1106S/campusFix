# 🚀 CampusFix

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0F172A,50:2563EB,100:06B6D4&height=220&section=header&text=CampusFix&fontSize=65&fontColor=ffffff&fontAlignY=38&desc=Report%20it.%20Track%20it.%20Resolve%20it.&descAlignY=60&descSize=18" width="100%" />

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=21&duration=3000&pause=1000&color=38BDF8&center=true&vCenter=true&width=650&lines=Smart+Campus+Maintenance+Platform;AI-Powered+Issue+Classification;Transparent+Issue+Resolution;Building+Smarter+Campuses" alt="Typing SVG" />

<br/>

![Hackathon](https://img.shields.io/badge/SolveX-Hackathon%202026-blueviolet?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-In%20Development-orange?style=for-the-badge)
![Team](https://img.shields.io/badge/Team-2%20Members-blue?style=for-the-badge)

**Real users. Real problems. Working solutions.**

</div>

---

## 🌟 About CampusFix

**CampusFix** is an intelligent, web-based campus issue reporting and resolution platform designed to transform how educational institutions manage infrastructure and maintenance problems.

From broken classroom equipment to electrical faults, water supply issues, and unreliable Wi-Fi, CampusFix brings students, faculty, administrators, and maintenance personnel together through one centralized platform.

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

### 👷 Staff Portal
- View assigned tasks
- Update issue status
- Add resolution notes
- Upload completion evidence
- Track maintenance history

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
    E --> F["👷 Staff Assignment"]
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
| Backend | Node.js + Express |
| Database | PostgreSQL |
| ORM | Prisma |
| AI | Google Gemini API |
| Image Storage | Cloudinary |
| Testing | Vitest |
| Deployment | Vercel + Render |

</div>

---

## 📂 Project Structure

```text
CampusFix/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── hooks/
│   ├── lib/
│   └── public/
│
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   └── utils/
│   ├── prisma/
│   └── tests/
│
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
- PostgreSQL

### 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
cd CampusFix
```

### 2. Install Dependencies

```bash
cd frontend
npm install

cd ../backend
npm install
```

### 3. Configure Environment Variables

Create a `.env` file inside the backend directory.

```env
PORT=5000
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/campusfix"

GEMINI_API_KEY=your_gemini_api_key

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

JWT_SECRET=your_secure_secret
```

Never commit actual credentials or API keys.

### 4. Initialize Database

From the backend directory:

```bash
npx prisma generate
npx prisma migrate dev
```

### 5. Run the Application

Terminal 1 – Backend:

```bash
cd backend
npm run dev
```

Terminal 2 – Frontend:

```bash
cd frontend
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

*Impact will be evaluated through real-user testing during the hackathon.*

---

## 🧪 Quality & Testing

We aim to validate CampusFix through:

- API and integration testing.
- Authentication and role-based access testing.
- Issue lifecycle testing.
- AI classification evaluation.
- Duplicate detection testing.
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

🚧 **Currently under active development.**

Our mission is to build a functional, reliable, and deployable campus maintenance solution that solves a real-world problem.

---

<div align="center">

### 🌍 Building Smarter Campuses, One Issue at a Time.

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:06B6D4,50:2563EB,100:0F172A&height=120&section=footer" width="100%"/>

</div>
