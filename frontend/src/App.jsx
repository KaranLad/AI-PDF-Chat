import { useEffect, useState } from "react";
import "./App.css";

function App() {
  const [file, setFile] = useState(null);
  const [uploadResult, setUploadResult] = useState(null);
  const [documentId, setDocumentId] = useState(null);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [documents, setDocuments] = useState([]);
  const [showDocuments, setShowDocuments] = useState(false);

  useEffect(() => {
    if (!documentId) {
      return;
    }

    setMessages([]);

    const loadChatHistory = async () => {
      try {
        const response = await fetch(
          `http://127.0.0.1:8000/chat-history/${documentId}`
        );

        const data = await response.json();

        setMessages(
          data.map((chat) => ({
            question: chat.question,
            answer: chat.answer,
            sources: chat.sources,
          }))
        );
      } catch (error) {
        console.error("Failed to load chat history:", error);
      }
    };

    loadChatHistory();
  }, [documentId]);

  useEffect(() => {
    loadDocuments();
  }, []);

  const loadDocuments = async () => {
    try {
      const response = await fetch(
        "http://127.0.0.1:8000/documents"
      );

      const data = await response.json();

      setDocuments(data);
    } catch (error) {
      console.error("Failed to load documents:", error);
    }
  };

  // Delete single document
  const deleteDocument = async (documentIdToDelete) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this document?"
    );

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/documents/${documentIdToDelete}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.detail || "Failed to delete document.");
        return;
      }

      if (documentId === documentIdToDelete) {
        setDocumentId(null);
        setMessages([]);
        setUploadResult(null);
      }

      setError("");
      loadDocuments();

    } catch (error) {
      console.error("Delete failed:", error);
      setError("Failed to delete document.");
    }
  };

  // Delete all documents
  const deleteAllDocuments = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to delete all documents?"
    );

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/documents",
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.detail || "Failed to delete all documents.");
        return;
      }

      setDocuments([]);
      setDocumentId(null);
      setMessages([]);
      setUploadResult(null);
      setFile(null);
      setError("");
      setShowDocuments(false);

    } catch (error) {
      console.error("Delete all failed:", error);
      setError("Failed to delete all documents.");
    }
  };

  // Upload PDF file
  const uploadPDF = async () => {
    if (!file) {
      alert("Please select a PDF first.");
      return;
    }

    if (file.type !== "application/pdf") {
      setError("Please select a PDF file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("PDF size must be less than 10 MB.");
      return;
    }

    setError("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/upload-pdf",
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.detail || "PDF upload failed.");
        return;
      }

      setUploadResult(data);
      setDocumentId(data.document_id);
      setError("");
      setFile(null);

      loadDocuments();

    } catch (error) {
      console.error("Upload failed:", error);
    }
  };

  // Clear chat history
  const clearChat = async () => {
    if (!documentId) {
      setError("Please select a document first.");
      return;
    }

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/chat-history/${documentId}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.detail || "Failed to clear chat.");
        return;
      }

      setMessages([]);

      console.log(data.message);
      console.log("Deleted chats:", data.deleted_count);

    } catch (error) {
      console.error("Failed to clear chat:", error);
    }
  };

  // User asks question
  const askQuestion = async () => {
    if (!question.trim()) {
      alert("Please enter a question.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/ask",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: question,
            document_id: documentId,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.detail || "Something went wrong.");
        setLoading(false);
        return;
      }

      setMessages((previousMessages) => [
        ...previousMessages,
        {
          question: question,
          answer: data.answer,
          sources: data.sources,
        },
      ]);

      setQuestion("");
      setLoading(false);

    } catch (error) {
      console.error("Question failed:", error);
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const selectedDocument = documents.find(
    (document) => document.document_id === documentId
  );

  return (
    <div className="app">

      <h1>AI PDF Chat</h1>

      <div className="upload-section">

        <input
          type="file"
          accept=".pdf"
          onChange={(event) => {
            setFile(event.target.files[0]);
          }}
        />

        <button onClick={uploadPDF}>
          Upload PDF
        </button>

        {file && (
          <p>
            Selected file: {file.name}
          </p>
        )}

      </div>

      {uploadResult && (
        <div className="upload-result">

          <h3>Upload Successful</h3>

          <p>File: {uploadResult.filename}</p>
          <p>Chunks: {uploadResult.chunk_count}</p>
          <p>Document ID: {uploadResult.document_id}</p>

        </div>
      )}

      {documents.length > 0 && (
        <div className="documents-section">

          <button
            className="documents-toggle"
            onClick={() => setShowDocuments(!showDocuments)}
          >
            📁 Your Documents
            <span>
              {showDocuments ? "▲" : "▼"}
            </span>
          </button>

          {showDocuments && (
            <div className="documents-list">

              <button
                className="delete-all-button"
                onClick={deleteAllDocuments}
              >
                Delete All
              </button>

              {documents.map((document) => (
                <div
                  className={`document-item ${
                    documentId === document.document_id
                      ? "selected"
                      : ""
                  }`}
                  key={document.document_id}
                >

                  <p>{document.filename}</p>

                  <button
                    onClick={() =>
                      setDocumentId(document.document_id)
                    }
                  >
                    {documentId === document.document_id
                      ? "Selected"
                      : "Select"}
                  </button>

                  <button
                    onClick={() =>
                      deleteDocument(document.document_id)
                    }
                  >
                    Delete
                  </button>

                </div>
              ))}

            </div>
          )}

        </div>
      )}

      {documentId && (
        <div>

          <h2>Ask a Question</h2>

          {selectedDocument && (
            <p className="selected-document">
              📄 {selectedDocument.filename}
            </p>
          )}

          <div className="chat-input">

            <input
              type="text"
              placeholder="Ask something about the PDF..."
              value={question}
              onChange={(event) => {
                setQuestion(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !loading) {
                  askQuestion();
                }
              }}
            />

            <button
              onClick={askQuestion}
              disabled={loading}
            >
              {loading ? "Thinking..." : "Ask"}
            </button>

            <button onClick={clearChat}>
              Clear Chat
            </button>

          </div>

          {error && (
            <p>{error}</p>
          )}

          {messages.map((message, index) => (
            <div
              key={index}
              className="chat-message"
            >

              <div className="user-message">

                <h3>You</h3>

                <p>{message.question}</p>

              </div>

              <div className="ai-message">

                <h3>AI</h3>

                <p>{message.answer}</p>

                {message.sources &&
                  message.sources.length > 0 && (
                    <div className="sources">

                      <h4>Sources</h4>

                      {message.sources.map(
                        (source, sourceIndex) => (
                          <div
                            className="source-card"
                            key={sourceIndex}
                          >

                            <div className="source-header">

                              <strong>
                                {source.filename}
                              </strong>

                              <span>
                                Distance:{" "}
                                {source.distance.toFixed(4)}
                              </span>

                            </div>

                            <p>{source.content}</p>

                          </div>
                        )
                      )}

                    </div>
                  )}

              </div>

            </div>
          ))}

        </div>
      )}

    </div>
  );
}

export default App;