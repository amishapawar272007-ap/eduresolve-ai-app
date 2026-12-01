# EduResolve AI

**Grievance Root-Cause Intelligence and Repeat-Complaint Prevention**  
*Built for the PromptWars × DevLinkHub Challenge*

EduResolve AI helps colleges and institutions collect student grievances safely, detect recurring complaint patterns, generate evidence-grounded root-cause hypotheses using Gemini AI, and prevent repeat issues through staff verification and systemic fixes.

---

## Key Features

- **Operational Dashboard:** Tracks total complaints, open/investigating vs. resolved counts, average resolution time, repeat complaint percentage, top recurring problem, category distribution across all 6 campus departments, and a searchable/filterable grievance registry (seeded with 40 realistic grievances `C101`–`C140`).
- **Privacy-Safe Complaint Submission:** Optional student name for anonymous reporting, plus client- and server-side checks that block passwords, OTPs, card numbers, bank account details, and 12-digit national IDs.
- **Gemini AI Grievance Analysis (`AI suggests, staff verify.`):**
  - Extracts strictly stated facts and flags missing non-sensitive operational information.
  - Matches similar stored complaints (verified on the server against real complaint IDs).
  - Frames every possible root cause strictly as an **unverified hypothesis** with per-hypothesis confidence (`High` / `Medium` / `Low`), supporting evidence, and verification steps.
  - Lets staff **Mark Verified** or **Reject** each hypothesis and **Generate Ticket** summaries for responsible departments.
  - Flags `Resolved` complaints with **Needs Check** if closed without staff verification notes.
- **Repeated Complaint Groups:** Clusters recurring symptom patterns across Scholarship, Exam & Fee Payments, Classroom AV, Faculty Timetables, and Campus Portal/Infrastructure while warning that correlation does not prove a single common cause until inspected.
- **Prevention, Investigation & AI Audit:** Lets staff save investigation notes, track status transitions, review AI-recommended prevention strategies, and run a 2-layer **AI Audit Check** for unsupported claims or privacy risks.
- **Share & Export:** Copy direct links to any form/view, copy a review package, or export `.txt` and `.json` reports.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend:** Node.js, Express (`server.ts`)
- **AI & Validation:** `@google/genai` (`gemini-4-hydrogen` with automatic retry & `gemini-3.1-flash-lite` fallback), Zod

---

## Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your server-side Gemini API key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-4-hydrogen
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Build and run in production:**
   ```bash
   npm run build
   npm start
   ```

## Deploying on Vercel

The Express backend runs as one Vercel serverless function (`api/index.js`, bundled from `server.ts`).

1. Import the repo in Vercel (Framework: Vite; build command `npm run build`, output `dist`).
2. Add these Environment Variables, then deploy:
   - `GEMINI_API_KEY` – your Gemini API key
   - `ADMIN_PASSCODE` – the Administrator passcode you choose (at least 6 characters)
   - `GEMINI_MODEL` – optional; see `.env.example`
3. After editing `server.ts` or anything in `src/lib`, run `npm run build:api` and commit the updated `api/index.js`.

Note: serverless storage is temporary (`/tmp`), so submitted demo data may reset. Use **Reset Demo Data** to restore the seeded set.
