# SmartHire

AI-assisted job application tracker. You save each application, paste the job description and your resume, and get an ATS-style match score, overlapping keywords, gaps, and edit tips.

- **API:** Node.js, Express, MongoDB, JWT auth
- **Scoring:** Python FastAPI service. Uses Gemini when `GEMINI_API_KEY` is set, otherwise a keyword match so the app still runs
- **Queue:** BullMQ + Redis when `REDIS_URL` is set. Without Redis, the API scores in the background of the same process
- **Web:** React + Vite dashboard

## Run locally

MongoDB must be running.

```bash
# API
cd backend
cp .env.example .env   # set MONGO_URI and JWT_SECRET
npm install
npm run dev

# AI service (second terminal)
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8000

# Web (third terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

Optional Gemini scoring: put `GEMINI_API_KEY` in `ai-service/.env`.
Optional Redis queue: set `REDIS_URL=redis://127.0.0.1:6379` in `backend/.env`. The API process starts the BullMQ worker.

## Docker

```bash
cp .env.example .env
# Replace the placeholder passwords and secrets in .env with strong random values.
docker compose up --build
```

Then run the frontend with `npm run dev` inside `frontend`. The API is on port 5000.

``MONGO_ROOT_USERNAME`, `MONGO_ROOT_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET`,
`AI_SERVICE_SECRET`, and optionally `GEMINI_API_KEY` must be set in the shell or
in a `.env` file before `docker compose up`. MongoDB, Redis, and the AI service
are kept on the private Docker network and are not published to host ports.

Set `CORS_ORIGINS` to the deployed frontend origin(s). In production, terminate
HTTPS at an ingress or reverse proxy and expose only that proxy to the public
internet. API containers run as non-root users.
