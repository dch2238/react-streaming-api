import asyncio  # Lets us pause asynchronously (await asyncio.sleep) without blocking other requests
import json     # Converts Python dicts to JSON strings for SSE payloads
import os       # Reads environment variables loaded from .env
from typing import AsyncGenerator  # Type hint for async functions that `yield` chunks over time

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse  # Sends response chunks incrementally instead of all at once
from openai import AsyncOpenAI  # Non-blocking OpenAI-compatible client (works with Ollama, OpenAI, Gemini, Groq)
from pydantic import BaseModel  # Validates incoming JSON request bodies

# Reads key=value pairs from backend/.env into os.environ
load_dotenv()

# Fallback defaults are used if a variable is missing from .env
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "http://localhost:11434/v1")
LLM_API_KEY = os.getenv("LLM_API_KEY", "ollama")
LLM_MODEL = os.getenv("LLM_MODEL", "llama3.2:1b")

app = FastAPI(title="Streaming Chat API")

# Browsers block React (localhost:5173) from calling FastAPI (localhost:8001) unless CORS allows it
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Shared async client pointing at whichever provider you configured in .env
client = AsyncOpenAI(base_url=LLM_BASE_URL, api_key=LLM_API_KEY)


# FastAPI automatically validates POST JSON against this schema and returns 422 if invalid
class StreamRequest(BaseModel):
    question: str
    mode: str = "mock"          # Either "mock" (no LLM) or "llm" (uses AsyncOpenAI)
    history: list[dict] = []    # Optional prior chat messages: [{"role": "user", "content": "..."}]


def sse(payload: dict | str) -> str:
    """Format a single Server-Sent Event frame.
    The SSE spec requires: `data: <content>\n\n` (double newline marks end of event).
    """
    data = payload if isinstance(payload, str) else json.dumps(payload)
    return f"data: {data}\n\n"


async def mock_stream(question: str) -> AsyncGenerator[str, None]:
    # Simulates an LLM response so you can test streaming UI without any API key or Ollama
    reply = (
        f"You asked: '{question}'. "
        "This response is being streamed word by word from the mock FastAPI SSE endpoint "
        "without calling any LLM. You can hit Stop at any time to abort the stream."
    )
    for word in reply.split(" "):
        yield sse({"delta": word + " "})  # Immediately flush this word to the client
        await asyncio.sleep(0.06)         # Small delay so you can visually watch tokens arrive
    yield sse("[DONE]")                   # Signal to React that the stream is finished


async def llm_stream(question: str, history: list[dict]) -> AsyncGenerator[str, None]:
    # Combine previous turns with the new question (OpenAI chat format)
    messages = [*history, {"role": "user", "content": question}]
    try:
        # stream=True returns an async iterator of partial token chunks
        stream = await client.chat.completions.create(
            model=LLM_MODEL,
            messages=messages,
            stream=True,
        )
        async for chunk in stream:
            # Some chunks (like the final metadata chunk) have no text delta
            delta = chunk.choices[0].delta.content if chunk.choices else None
            if delta:
                yield sse({"delta": delta})
    except Exception as exc:
        # Send the error over the stream so the UI can display it cleanly
        yield sse({"error": str(exc)})
    finally:
        # Always close the stream with [DONE], even if an error occurred
        yield sse("[DONE]")


@app.get("/api/health")
async def health():
    # Simple endpoint to verify the server is alive and see which model is active
    return {"status": "ok", "model": LLM_MODEL, "base_url": LLM_BASE_URL}


@app.post("/api/stream")
async def stream_answer(req: StreamRequest):
    # Pick which async generator to stream from based on the mode sent by React
    generator = (
        mock_stream(req.question)
        if req.mode == "mock"
        else llm_stream(req.question, req.history)
    )
    # text/event-stream tells the browser/proxy not to buffer the response
    return StreamingResponse(generator, media_type="text/event-stream")