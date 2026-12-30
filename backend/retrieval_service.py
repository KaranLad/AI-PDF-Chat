from chromaDB_service import collection


def search_documents(query_embedding, document_id, top_k=3):
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        where={
            "document_id": document_id
        }
    )

    if not results["documents"] or not results["documents"][0]:
        return None

    distances = results["distances"][0]

    print("Retrieved distances:", distances)

    return {
        "documents": results["documents"][0],
        "metadatas": results["metadatas"][0],
        "distances": distances
    }