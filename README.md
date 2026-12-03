# Yoku

Pop through a better day. Habits earn points, chores earn pocket money.

- **App:** React 19 + Vite + Tailwind 4, hosted on Vercel
- **API:** Express on Google Cloud Run, Sydney (`australia-southeast1`)
- **Data:** Firestore, Sydney. The app never talks to Firestore directly; every request goes through the API, which only ever reads and writes under `users/{your id}`.
- **Sign-in:** Google only. We keep your name and email, nothing else.

Spec, designs and design system live in the Better Habit App project in Claude.

## Run it locally

You need [Node.js 22 LTS](https://nodejs.org) and Git.

```bash
git clone https://github.com/jamesmac333/yoku
cd yoku
npm install
npm run dev        # open http://localhost:3000 and click "Sign in as a test user"
```

`npm test` runs the rules and API tests, `npm run lint` type-checks.

Local data is saved to `dev-data.json` (ignored by git). To try real Google sign-in locally, set `GOOGLE_CLIENT_ID` and add `http://localhost:3000` as an authorised JavaScript origin on the OAuth client.

## Going live (one-time setup)

You do these in the Google Cloud and Vercel consoles. Use a new Google Cloud project, e.g. `yoku-app`.

### 1. Google sign-in client
1. Google Cloud console → **APIs & Services → OAuth consent screen**: External, app name **Yoku**, your email as support contact. Scopes: just the defaults (email, profile, openid). Leave it in **Testing** and add yourself and friends as test users, or publish it.
2. **Credentials → Create credentials → OAuth client ID → Web application**, name `Yoku web`.
3. Authorised JavaScript origins: your Vercel address (e.g. `https://yoku.vercel.app`, plus your domain later) and `http://localhost:3000`.
4. Copy the client ID (ends in `.apps.googleusercontent.com`).

### 2. Firestore
1. **Firestore → Create database**, Native mode, location **australia-southeast1 (Sydney)**, database id `(default)`.
2. Rules: paste `firestore.rules` (closes all direct access).

### 3. Cloud Run API
In Cloud Shell, in the project:

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com firestore.googleapis.com
gcloud artifacts repositories create yoku --repository-format=docker --location=australia-southeast1
gcloud iam service-accounts create yoku-api --display-name="Yoku API"
gcloud projects add-iam-policy-binding $(gcloud config get-value project) \
  --member="serviceAccount:yoku-api@$(gcloud config get-value project).iam.gserviceaccount.com" --role="roles/datastore.user"
openssl rand -hex 32 | gcloud secrets create yoku-session-secret --data-file=-
gcloud secrets add-iam-policy-binding yoku-session-secret \
  --member="serviceAccount:yoku-api@$(gcloud config get-value project).iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
```

Then deploy from the repo (Cloud Build trigger on `main`, or by hand):

```bash
gcloud builds submit --config cloudbuild.yaml --substitutions=_GOOGLE_CLIENT_ID=YOUR_CLIENT_ID
```

Copy the service URL it prints (like `https://yoku-api-xxxx.australia-southeast1.run.app`).

### 4. Vercel
1. Import `jamesmac333/yoku` into Vercel. It picks up `vercel.json` (build `vite build`, output `dist/client`).
2. In `vercel.json`, replace `REPLACE-WITH-CLOUD-RUN-URL` with the Cloud Run host from step 3 and push.
3. Add the Vercel address to the OAuth client's authorised JavaScript origins (step 1.3).

Open the Vercel address and sign in with Google.

## Build plan

1. ✅ Foundations: sign-in, sessions, per-user data, deploy config
2. Data model and API: tasks, completions, day packs, pay periods
3. Onboarding (7 screens), task bank
4. Today: morning fill, the pack, popping, undo, edit/swap/remove, 3am reset
5. Library, Bank, Payday, daily goal
6. Profile, Settings, desktop layouts
