# ProblemPad

ProblemPad is a personal DSA problem library with an integrated editor, saved drafts, test cases, Firebase-powered hybrid AI, and OnlineCompiler.io-backed code execution.

**[Try the live demo](https://problempad-gy2q.onrender.com)**

## See hybrid AI in action

1. Sign in or create an account. Open a problem from **My problems**. If your library is empty, choose **New problem** and create a simple one that asks you to return the sum of two numbers.
2. In the editor, enter a solution with a small mistake. For the sum example, use `return a - b` inside a Python method that accepts `a` and `b`. Click **Correct with AI**. You can keep editing while it runs.
3. When **Correction available** appears, read the badge beside it. **On-device AI** means the browser generated this result locally. **Cloud fallback** means Firebase used the cloud model for this request. Click **Correction available** to inspect the suggested fix.

<details>
<summary>See both outcomes from real ProblemPad runs</summary>

**On-device test generation** — the green message confirms the device generated the test cases in this earlier version of the UI.

![Test generator reporting “Generated on your device”](docs/demo/on-device AI test case generation.png)

**Cloud code correction** — the editor shows the Cloud fallback badge beside Correction available.

![Correct with AI result with the Cloud fallback badge](docs/demo/cloud-correction.png)

</details>

## Stack and layout

- `frontend/`: React 19, Vite, React Router, Tailwind CSS, Monaco, Firebase AI Logic, Axios and Lucide.
- `backend/`: Express ES modules, Mongoose, JWT, bcrypt, Zod and OnlineCompiler.io execution integration.
- MongoDB stores users, problems and test cases, collections, drafts and submissions.

## Setup

Node.js 20+ is recommended. The workspace root `.env` is loaded by the backend. Copy `.env.example` to `.env` and set `MONGO_URI` and a long random `JWT_SECRET`. OnlineCompiler.io execution requires `ONLINECOMPILER_API_KEY`; its Judge0-compatible endpoint is used by default.

For local development, run MongoDB separately or use MongoDB Atlas. If using Atlas, allow your machine's IP in Atlas Network Access and use the Atlas connection string as `MONGO_URI`.

Install and run:

```sh
npm install
npm --prefix backend install
npm --prefix frontend install
npm run dev
```

Frontend: `http://localhost:5173`. API: `http://127.0.0.1:4000/api/health`.

## Integrations

### Firebase AI Logic

The frontend uses the Firebase AI Logic Web SDK for problem drafting, test generation, progressive hints, code reviews, corrections and explanations. It prefers the on-device model in a supported browser and falls back to the Gemini Developer API through Firebase when needed. The source badge shows where Firebase says each response was generated.

Register a Firebase web app, enable AI Logic with the Gemini Developer API, and configure App Check with a reCAPTCHA Enterprise site key for the deployed frontend domain. Put the web app configuration in `frontend/.env.local`:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_APPCHECK_SITE_KEY=
```

For localhost development, register your browser's App Check debug token under **App Check → Apps → Manage debug tokens**. Keep that token private. On deployment, set the same frontend variables at build time and point `VITE_API_URL` to the deployed backend URL including `/api`. The backend does not require a Gemini API key.

**Test generation** uses two authenticated backend routes. The frontend fetches the problem-specific prompt from `GET /api/problems/:id/test-generation-prompt`, calls Firebase AI Logic, then sends candidates to `POST /api/problems/:id/save-generated-tests`. The backend checks input formats, removes duplicates and saves new cases as unverified. Review their expected outputs before approving them.

### Code execution

Code execution sends source and input to OnlineCompiler.io's Judge0-compatible submissions endpoint (`https://api.onlinecompiler.io/api/judge0`). Add your REST API key as `ONLINECOMPILER_API_KEY` in the project root `.env`; set `ONLINECOMPILER_API_URL` only if you need to override the endpoint. The backend keeps the key server-side and sends code with stdin, then compares the returned output with each expected output. Function-only problems may need a language-specific harness added to the problem definition. Legacy `JUDGE0_API_KEY` and `JUDGE0_API_URL` variables remain supported for existing configurations.

By default, CORS accepts requests from any frontend origin. Set `CLIENT_ORIGIN` in the backend host to the frontend's exact origin (for example, `https://your-app.onrender.com`, with no path) when you are ready to restrict browser access. Multiple frontend origins can be comma-separated; localhost origins remain enabled for development.

## Security and current limits

Passwords use bcrypt. API routes require a bearer JWT; private problems, drafts and submissions are scoped to their owner. Hidden test inputs and expected outputs are filtered from reads by non-owners. Markdown is rendered as React text with raw HTML disabled. `.env` is gitignored.

MVP limitations: authentication uses browser local storage tokens; use HTTPS in deployment and consider HttpOnly cookie sessions with CSRF protections. Public sharing is available for problem reads but there is no public profile/discovery UI. Collection membership can be added and removed with the collection routes. Sample tests can be run directly; Submit runs handwritten cases and verified AI cases. AI-generated cases are never auto-approved. A production judge deployment should add execution quotas, queueing, stricter provider timeouts and an isolated self-hosted execution environment.

## Commands

- `npm run dev`: API and frontend development servers.
- `npm run build`: frontend production build.
- `npm --prefix backend test`: backend Node test runner.
- `npm --prefix backend start`: production API process.

## License

ProblemPad is licensed under the [Apache License, Version 2.0](LICENSE).
