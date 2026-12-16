"""Knowledge Base and Web Search API endpoints (Grokipedia)."""

import json
import logging
import math
from typing import TYPE_CHECKING, TypedDict

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse

from ..knowledge_schema import GrokipediaRequest, IngestRequest, SearchRequest
from ..services.web_search_service import web_search_service

if TYPE_CHECKING:
    from ..services.embedding_service import EmbeddingService

try:
    from ..services.embedding_service import embedding_service as _embedding_service
except ImportError:
    embedding_service: "EmbeddingService | None" = None
else:
    embedding_service = _embedding_service

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])
logger = logging.getLogger(__name__)


class KnowledgeSearchResult(TypedDict, total=False):
    """A local or web result normalized for the combined search response."""

    text: str
    score: float
    source: str
    url: str


def _require_embedding_service() -> "EmbeddingService":
    if embedding_service is None:
        raise HTTPException(
            status_code=503,
            detail="Knowledge base embeddings unavailable (ML dependencies not installed).",
        )
    return embedding_service


def _require_admin(x_admin_token: str | None, authorization: str | None) -> None:
    import os

    admin_token = (os.getenv("ADMIN_API_TOKEN") or "").strip()
    if not admin_token:
        raise HTTPException(
            status_code=403,
            detail="Knowledge ingest is disabled unless ADMIN_API_TOKEN is configured.",
        )
    bearer = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else ""
    provided = (x_admin_token or bearer or "").strip()
    if provided != admin_token:
        raise HTTPException(status_code=401, detail="Admin token required")


@router.post("/ingest")
async def ingest_documents(
    request: IngestRequest,
    x_admin_token: str | None = Header(default=None, alias="X-Admin-Token"),
    authorization: str | None = Header(default=None),
):
    """Ingest documents into the knowledge base (admin-gated)."""
    _require_admin(x_admin_token, authorization)
    service = _require_embedding_service()
    valid_documents = [doc.strip() for doc in request.documents if doc and doc.strip()]
    if not valid_documents:
        raise HTTPException(status_code=400, detail="No non-empty documents provided")

    try:
        await service.build_index(valid_documents)

        return {
            "success": True,
            "count": len(valid_documents),
            "message": "Knowledge base updated",
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Failed to ingest documents: {exc}")
        raise HTTPException(status_code=500, detail="Request failed") from exc


@router.post("/search")
async def search_knowledge(request: SearchRequest):
    """
    Search the knowledge base and optionally the web.

    Local squared L2 distances become affinity scores 1/(1+distance), preserving
    nearest-first order. Web scores retain their provider's higher-is-better
    scale. These are ranking heuristics, not calibrated relevance probabilities.
    """
    query = request.normalized_query()
    if not query:
        raise HTTPException(status_code=400, detail="Search query must not be empty")

    try:
        results: list[KnowledgeSearchResult] = []

        # First, search local knowledge base if available
        if embedding_service and embedding_service.index:
            local_results = await embedding_service.search(query, request.top_k)
            # FAISS IndexFlatL2 returns smaller-is-better squared distances.
            # Convert to a bounded affinity before the higher-is-better merge.
            for text, distance in local_results:
                distance = float(distance)
                if not math.isfinite(distance) or distance < 0:
                    continue
                results.append({
                    "text": text,
                    "score": 1.0 / (1.0 + distance),
                    "source": "local",
                })

        # Then, search the web if enabled
        if request.use_web_search:
            web_results = await web_search_service.search_web(
                query,
                max_results=request.top_k
            )
            results.extend([
                {
                    "text": f"{r['title']}: {r['content']}",
                    "score": r.get("score", 0.5),
                    "source": "web",
                    "url": r.get("url", "")
                }
                for r in web_results if not r.get("unavailable")
            ])

        # Sort by score and limit results
        results.sort(key=lambda x: x["score"], reverse=True)
        results = results[:request.top_k * 2]  # Return more results when combining sources

        return {"success": True, "results": results}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Knowledge search failed: {exc}")
        raise HTTPException(status_code=500, detail="Request failed") from exc


@router.post("/grokipedia/stream")
async def grokipedia_stream(request: GrokipediaRequest):
    """
    Streamed Grokipedia article with real-time web search integration.
    """
    query = request.normalized_query()
    if not query:
        raise HTTPException(status_code=400, detail="Search query must not be empty")

    async def stream_generator():
        try:
            # 1. Search (First step is non-streamed for context gathering)
            logger.info(f"Grokipedia search for: {query}")
            search_results = await web_search_service.search_web(
                query,
                max_results=request.max_results,
                search_depth=request.search_depth
            )
            logger.info(f"Found {len(search_results)} sources")

            # 2. Yield metadata first so the frontend knows sources
            yield f"data: {json.dumps({'type': 'metadata', 'sources': search_results})}\n\n"

            # 3. Stream the answer
            async for chunk in web_search_service.stream_answer(
                query,
                context_results=search_results
            ):
                if chunk:
                    yield f"data: {json.dumps({'type': 'content', 'delta': chunk})}\n\n"

            yield "data: [DONE]\n\n"
        except Exception as e:
            logger.error(f"Grokipedia stream error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': 'Request failed'})}\n\n"
            yield "data: [DONE]\n\n"

    return StreamingResponse(stream_generator(), media_type="text/event-stream")


@router.post("/grokipedia")
async def grokipedia_search(request: GrokipediaRequest):
    """
    Grokipedia-style deep search with AI-generated answers.
    """
    query = request.normalized_query()
    if not query:
        raise HTTPException(status_code=400, detail="Search query must not be empty")

    try:
        search_results = await web_search_service.search_web(
            query,
            max_results=request.max_results,
            search_depth=request.search_depth
        )

        # For non-streaming, collect the streamed answer.
        answer = ""
        async for chunk in web_search_service.stream_answer(query, context_results=search_results):
            answer += chunk

        return {
            "success": True,
            "query": query,
            "answer": answer,
            "sources": search_results,
            "search_depth": request.search_depth
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Grokipedia search failed: {exc}")
        raise HTTPException(status_code=500, detail="Request failed") from exc


@router.get("/stats")
async def knowledge_stats():
    """Return knowledge base stats."""
    count = len(embedding_service.documents) if embedding_service and embedding_service.documents else 0
    return {
        "success": True,
        "documents": count,
        "web_search_enabled": True,
        "tavily_enabled": web_search_service.use_tavily
    }
