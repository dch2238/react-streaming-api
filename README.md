# Streaming Chat UI

A minimal React + TypeScript streaming Q&A app using **`axios` (`adapter: 'fetch'`, `responseType: 'stream'`)** and a **Python FastAPI** Server-Sent Events (SSE) backend.

## Features
- **Mock (No LLM)** — streams a simulated answer word by word via SSE.
- **Local / Cloud LLM** — connects to any OpenAI-compatible API (Ollama, OpenAI, Google Gemini, Groq) via `backend/.env`.
- **Custom URL** — stream directly from any existing SSE or plain-text endpoint.
- **Stop button** — cancels in-flight streams immediately using `AbortController`.

## Project Structure
```text
streaming_chat_ui/
├── backend/
│   ├── main.py              # FastAPI SSE server (/api/health, /api/stream)
│   ├── requirements.txt     # Python dependencies
│   └── .env.example         # Sample LLM config (Ollama, OpenAI, Gemini, Groq)
└── frontend/
    ├── vite.config.ts       # Proxies /api -> http://localhost:8001
    └── src/
        ├── types.ts         # ChatMessage & StreamMode types
        ├── streamClient.ts  # axios ReadableStream + SSE parser
        ├── App.tsx          # Chat UI (useState, useRef, useEffect)
        └── index.css        # Clean responsive styles
```

## Quick Start

### 1. Backend (FastAPI)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Optional: edit with your LLM provider/key
uvicorn main:app --reload --port 8001
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.
