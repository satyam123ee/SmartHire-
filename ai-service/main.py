import json
import os
import re
import urllib.error
import urllib.request
import secrets

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field


def load_dotenv() -> None:
    path = os.path.join(os.path.dirname(__file__), ".env")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_dotenv()

app = FastAPI(title="SmartHire AI", version="1.0.0")

STOP = {
    "with", "that", "this", "from", "your", "have", "will", "about", "their",
    "they", "them", "been", "were", "which", "what", "when", "where", "into",
    "using", "used", "work", "working", "role", "team", "ability", "skills",
    "skill", "experience", "years", "year", "including", "include", "strong",
    "other", "such", "than", "then", "also", "across", "within", "over",
    "under", "after", "before", "should", "would", "could", "must", "need",
    "needs", "looking", "join", "company", "position", "candidate", "candidates",
    "responsibilities", "requirements", "preferred", "plus", "well", "good",
    "great", "best", "make", "help", "build", "building", "develop", "developing",
    "and", "the", "for", "you", "our", "are", "job", "per", "via", "etc",
}


class ScoreRequest(BaseModel):
    resumeText: str = Field(min_length=1, max_length=12000)
    jobDescriptionText: str = Field(min_length=1, max_length=12000)


def tokens(text: str) -> list[str]:
    return re.findall(r"[a-zA-Z][a-zA-Z0-9+.#-]{2,}", text.lower())


def keywords_from_jd(jd: str, limit: int = 12) -> list[str]:
    counts: dict[str, int] = {}
    for tok in tokens(jd):
        if tok in STOP or len(tok) < 4:
            continue
        counts[tok] = counts.get(tok, 0) + 1
    ranked = sorted(counts, key=lambda key: (-counts[key], key))
    return ranked[:limit]


def local_score(resume: str, jd: str) -> dict:
    keys = keywords_from_jd(jd)
    resume_tokens = set(tokens(resume))
    matched = [key for key in keys if key in resume_tokens]
    missing = [key for key in keys if key not in resume_tokens]

    if not keys:
        score = 40 if len(resume) > 400 else 15
    else:
        score = round(100 * len(matched) / len(keys))

    tips = [f"Add a bullet that shows hands-on work with {word}." for word in missing[:4]]
    if len(resume) < 400:
        tips.append("Expand the resume with what you shipped, the stack, and the result.")
    if not tips:
        tips.append("Mirror the job description's tool names in the first line of each bullet, then state the outcome.")

    return {
        "score": score,
        "keywords": matched,
        "missingKeywords": missing,
        "tips": tips[:6],
        "provider": "keyword",
    }


def clamp_score(value) -> int:
    try:
        number = int(round(float(value)))
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Gemini returned an invalid score") from exc
    return max(0, min(100, number))


def as_strings(value, limit: int) -> list[str]:
    if not isinstance(value, list):
        return []
    cleaned = []
    for item in value:
        text = str(item).strip()
        if text:
            cleaned.append(text[:120])
    return cleaned[:limit]


def gemini_score(resume: str, jd: str) -> dict:
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    key = os.environ["GEMINI_API_KEY"]
    prompt = (
        "You are an applicant tracking system. Compare the resume to the job description. "
        "Return only JSON with keys score (integer 0-100), keywords (skills from the job "
        "that appear in the resume, max 12), missingKeywords (important job skills absent "
        "from the resume, max 12), and tips (max 5 short, specific resume edits). "
        "Do not invent employers or degrees.\n\n"
        f"JOB DESCRIPTION:\n{jd[:12000]}\n\nRESUME:\n{resume[:12000]}"
    )
    payload = json.dumps(
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }
    ).encode()
    request = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            body = json.loads(response.read().decode())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")[:400]
        raise HTTPException(status_code=502, detail=f"Gemini error: {detail}") from exc
    except urllib.error.URLError as exc:
        raise HTTPException(status_code=502, detail=f"Gemini unreachable: {exc.reason}") from exc

    try:
        text = body["candidates"][0]["content"]["parts"][0]["text"]
        data = json.loads(text)
    except (KeyError, IndexError, json.JSONDecodeError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Gemini returned an unreadable response") from exc

    return {
        "score": clamp_score(data.get("score")),
        "keywords": as_strings(data.get("keywords"), 12),
        "missingKeywords": as_strings(data.get("missingKeywords"), 12),
        "tips": as_strings(data.get("tips"), 5),
        "provider": "gemini",
    }


@app.get("/health")
def health():
    return {"ok": True, "gemini": bool(os.getenv("GEMINI_API_KEY"))}


@app.post("/score")
def score(body: ScoreRequest, x_ai_service_secret: str | None = Header(default=None)):
    configured_secret = os.getenv("AI_SERVICE_SECRET")
    if not configured_secret:
        raise HTTPException(status_code=503, detail="AI service secret is not configured")
    if not x_ai_service_secret or not secrets.compare_digest(x_ai_service_secret, configured_secret):
        raise HTTPException(status_code=401, detail="Unauthorized")
    if os.getenv("GEMINI_API_KEY"):
        return gemini_score(body.resumeText, body.jobDescriptionText)
    return local_score(body.resumeText, body.jobDescriptionText)
