from pathlib import Path
from fastapi import FastAPI, File, UploadFile
import json
from pdf_service import extract_text_from_pdf
from chunking_service import split_text
from embedding_service import create_embeddings, create_query_embedding
from chromaDB_service import store_embeddings, collection
from fastapi import HTTPException
from retrieval_service import search_documents
from pydantic import BaseModel
from gemini_service import generate_answer
import uuid
from database import SessionLocal
from models import Document, ChatHistory
from fastapi.middleware.cors import CORSMiddleware

class QuestionRequest(BaseModel):
    question: str
    document_id: str

app = FastAPI(
    title="AI PDF Chat API",
    description="Backend API for an AI-powered PDF chat application.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_FOLDER = Path("../documents")
UPLOAD_FOLDER.mkdir(exist_ok=True)

@app.get("/")
def home():
    return{
        "message":"AI PDF Chat API is running"
    }

@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    if file.content_type != "application/pdf":
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    document_id = str(uuid.uuid4())
    file_name = f"{document_id}.pdf"
    file_path = UPLOAD_FOLDER / file_name


    file_content = await file.read()

    with open(file_path, "wb") as pdf_file:
        pdf_file.write(file_content)

    text = extract_text_from_pdf(file_path)

    if not text.strip():
        raise HTTPException(
            status_code=400,
            detail="Could not extract readable text from the PDF."
        )

    chunks = split_text(text)

    embeddings = create_embeddings(chunks)
    store_embeddings(
        chunks, 
        embeddings,
        document_id,
        file.filename
    ) 

    db = SessionLocal()

    document = Document(
        document_id=document_id,
        filename=file.filename
    )

    db.add(document)
    db.commit()
    db.close()

    return {
        "message": "PDF uploaded successfully",
        "document_id":document_id,
        "filename": file.filename,
        "text_length": len(text),
        "chunk_count":len(chunks),
        "embedding_count":len(embeddings)
    }

@app.get("/documents")
def get_documents():
    results = collection.get(
        include=["metadatas"]
    )

    documents = {}

    for metadata in results["metadatas"]:
        if metadata is None:
            continue
        document_id = metadata["document_id"]
        filename = metadata["filename"]

        documents[document_id] = {
            "document_id": document_id,
            "filename": filename
        }

    return list(documents.values())

@app.post("/ask")
def search(question_data: QuestionRequest):

    if not question_data.question.strip():
        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty."
        )

    if not question_data.document_id:
            raise HTTPException(
                status_code=400,
                detail="Please select a document first."
            )
    query_embedding = create_query_embedding(question_data.question)

    search_results = search_documents(
        query_embedding,
        question_data.document_id
    )

    if search_results is None:
            raise HTTPException(
                status_code=404,
                detail="Document not found."
            )
    relevant_chunks=search_results["documents"]
    
    metadatas = search_results["metadatas"]

    distances = search_results["distances"]

    context = "\n\n".join(relevant_chunks)

    answer = generate_answer(
        question_data.question,
        context
    )

    db = SessionLocal()

    chat = ChatHistory(
        document_id=question_data.document_id,
        question=question_data.question,
        answer=answer,
        sources=json.dumps([
            {
                "filename":metadata["filename"],
                "content":chunk,
                "distance":distance
            }
            for chunk, metadata, distance in zip(
                relevant_chunks,
                metadatas,
                distances
            )
        ])
    )

    db.add(chat)
    db.commit()
    db.close()

    return {
        "question": question_data.question,
        "answer": answer,
       "sources": [
    {
        "filename": metadata["filename"],
        "content": chunk,
        "distance": distance
    }
    for chunk, metadata, distance in zip(relevant_chunks, metadatas, distances)
]
    
    }

@app.get("/chat-history/{document_id}")
def get_chat_history(document_id: str):
    print("Received document_id:", document_id)
    db = SessionLocal()

    history = (
        db.query(ChatHistory)
        .filter(ChatHistory.document_id == document_id)
        .order_by(ChatHistory.created_at.asc())
        .all()
    )
    print("History found:", len(history))
    db.close()

    return [
        {
            "question": chat.question,
            "answer": chat.answer,
            "sources": json.loads(chat.sources) if chat.sources else [],
            "created_at": str(chat.created_at)
        }
        for chat in history
    ]


@app.delete("/chat-history/{document_id}")
def clear_chat_history(document_id: str):
    db = SessionLocal()

    deleted_count = (
        db.query(ChatHistory)
        .filter(ChatHistory.document_id == document_id)
        .delete()
    )

    db.commit()
    db.close()

    return {
        "message": "Chat history cleared successfully",
        "deleted_count": deleted_count
    }

@app.delete("/documents/{document_id}")
def delete_document(document_id: str):
    db = SessionLocal()

    document = (
        db.query(Document)
        .filter(Document.document_id == document_id)
        .first()
    )

    if not document:
        db.close()
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    collection.delete(
        where={
            "document_id": document_id
        }
    )
    file_path = UPLOAD_FOLDER / f"{document_id}.pdf"
    
    if file_path.exists():
        file_path.unlink()

    db.query(ChatHistory).filter(
        ChatHistory.document_id == document_id
    ).delete()

    db.delete(document)
    db.commit()
    db.close()

    return {
        "message": "Document deleted successfully."
    }

@app.delete("/documents")
def delete_all_documents():
    db = SessionLocal()

    try:
        # Get all Chroma document IDs
        results = collection.get()

        ids = results["ids"]

        # Delete all embeddings from ChromaDB
        if ids:
            collection.delete(ids=ids)

        # Delete all chat history and documents from MySQL
        db.query(ChatHistory).delete()
        db.query(Document).delete()

        db.commit()

        # Delete all uploaded PDF files
        for file_path in UPLOAD_FOLDER.glob("*.pdf"):
            file_path.unlink()

        return {
            "message": "All documents deleted successfully."
        }

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()