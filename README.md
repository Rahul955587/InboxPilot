# InboxPilot

AI-powered Gmail triage, reply drafting, human-review workflow, and daily email digest SaaS built with React, Vite, Tailwind CSS, Node.js, Express, MongoDB, Gmail API, and OpenAI API.

## Implemented Modules (Phases 1–7 Complete)

1. **Authentication & Gmail Integration**: Register/Login with bcrypt + JWT, Google OAuth 2.0 (`gmail.readonly`, `gmail.compose`), AES-256-GCM encrypted token storage, automatic OAuth token refresh, inbox synchronization with duplicate prevention, HTML-to-text parsing, and attachment metadata.
2. **AI Email Classification**: OpenAI structured JSON classification into 8 categories (`Work`, `Personal`, `Education`, `Finance`, `Promotions`, `Meetings`, `Support`, `Other`), intent, urgency (`Low`, `Medium`, `High`, `Critical`), sentiment, action required, and concise summary.
3. **AI Reply Generation**: Context-aware reply drafting in 3 tones (`professional`, `friendly`, `concise`), editable preview, and one-click **Save Draft to Gmail** (never auto-sends).
4. **Human Review System**: Deterministic safety escalation + AI flagging for job interviews, payment disputes, legal notices, complaints, sensitive messages, and low-confidence classifications with **Mark as Reviewed**, **Generate Reply**, **Save Draft**, **Archive from InboxPilot**, and **View Original Email** actions.
5. **Smart Dashboard**: Overview metrics (total received, AI processed, urgent, needs review, AI drafts, categorized), category and urgency volume charts, Important view, Category explorer, and search/pagination.
6. **End-of-Day Digest**: Scheduled `node-cron` daily digest aligned to each user's configured time and timezone, duplicate-safe per-day generation, AI summary + highlights, and optional Gmail delivery.
7. **Settings, Security & Deployment Readiness**: Rate limiting, `helmet`, strict `userId` isolation on all queries, Zod request validation, preferences management (`digestTime`, `timezone`, `aiProcessingEnabled`, `digestEmailEnabled`, `notificationsEnabled`), Gmail disconnect, and stored data deletion.

## API Endpoints

- `POST /api/auth/register` | `POST /api/auth/login` | `GET /api/auth/me`
- `PATCH /api/auth/settings` | `POST /api/auth/disconnect-gmail` | `DELETE /api/auth/emails`
- `GET /auth/google` | `GET /auth/google/callback`
- `GET /api/emails` | `POST /api/emails/sync` | `GET /api/emails/:id` | `POST /api/emails/:id/save-draft`
- `POST /api/ai/classify/:id` | `POST /api/ai/classify-batch` | `POST /api/ai/generate-reply`
- `GET /api/drafts` | `POST /api/drafts` | `PATCH /api/drafts/:id` | `DELETE /api/drafts/:id`
- `GET /api/review` | `PATCH /api/review/:id`
- `GET /api/digest` | `POST /api/digest/generate`
- `GET /api/dashboard/stats`

## Local Setup & Testing

```bash
# Backend
cd backend
npm install
npm test
npm run dev

# Frontend
cd frontend
npm install
npm run build
npm run dev
```

## Deployment Notes (Render + Vercel)

- **Backend (Render)**: Deploy `backend/` with start command `npm start`, set `NODE_ENV=production`, `MONGO_URI`, `FRONTEND_URL` (your Vercel URL), `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` (`https://<your-render-app>/auth/google/callback`), and `OPENAI_API_KEY`.
- **Frontend (Vercel)**: Deploy `frontend/` with build command `npm run build`, output directory `dist`, and environment variable `VITE_API_URL=https://<your-render-app>`.
