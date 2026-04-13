"""ChromaDB integration for long-term agent memory.

Each agent gets its own collection. A shared 'projects' collection
stores cross-agent project context.
"""

import chromadb

from server.config import CHROMA_DIR, AGENT_NAMES

_client: chromadb.ClientAPI | None = None


def get_client() -> chromadb.ClientAPI:
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    return _client


def get_collection(name: str) -> chromadb.Collection:
    """Get or create a named collection."""
    return get_client().get_or_create_collection(name=name)


def init_memory():
    """Initialize all agent memory collections."""
    client = get_client()
    for agent in AGENT_NAMES:
        client.get_or_create_collection(name=f"{agent}_memory")
    client.get_or_create_collection(name="shared_projects")


def store_memory(agent: str, content: str, metadata: dict | None = None):
    """Store a memory entry for an agent."""
    collection = get_collection(f"{agent}_memory")
    doc_id = f"{agent}-{collection.count()}"
    collection.add(
        documents=[content],
        metadatas=[metadata or {}],
        ids=[doc_id],
    )
    return doc_id


def search_memory(agent: str, query: str, limit: int = 10) -> list[dict]:
    """Semantic search across an agent's memory."""
    collection = get_collection(f"{agent}_memory")
    if collection.count() == 0:
        return []
    results = collection.query(query_texts=[query], n_results=min(limit, collection.count()))
    return [
        {"id": id_, "content": doc, "metadata": meta}
        for id_, doc, meta in zip(
            results["ids"][0],
            results["documents"][0],
            results["metadatas"][0],
        )
    ]


def clear_memory(agent: str) -> int:
    """Clear all memories for an agent. Returns count deleted."""
    collection = get_collection(f"{agent}_memory")
    count = collection.count()
    if count > 0:
        all_ids = collection.get()["ids"]
        collection.delete(ids=all_ids)
    return count


def delete_memory(agent: str, memory_id: str) -> bool:
    """Delete a specific memory entry."""
    collection = get_collection(f"{agent}_memory")
    try:
        collection.delete(ids=[memory_id])
        return True
    except Exception:
        return False


def get_memory_stats(agent: str) -> dict:
    """Get memory stats for an agent."""
    collection = get_collection(f"{agent}_memory")
    return {
        "agent": agent,
        "count": collection.count(),
    }


def store_project_memory(content: str, project_id: int, metadata: dict | None = None):
    """Store a memory in the shared projects collection."""
    collection = get_collection("shared_projects")
    meta = {"project_id": project_id, **(metadata or {})}
    doc_id = f"project-{project_id}-{collection.count()}"
    collection.add(documents=[content], metadatas=[meta], ids=[doc_id])
    return doc_id


def search_project_memory(query: str, project_id: int | None = None, limit: int = 10) -> list[dict]:
    """Search shared project memory, optionally filtered by project."""
    collection = get_collection("shared_projects")
    if collection.count() == 0:
        return []
    where = {"project_id": project_id} if project_id else None
    results = collection.query(
        query_texts=[query],
        n_results=min(limit, collection.count()),
        where=where,
    )
    return [
        {"id": id_, "content": doc, "metadata": meta}
        for id_, doc, meta in zip(
            results["ids"][0],
            results["documents"][0],
            results["metadatas"][0],
        )
    ]
