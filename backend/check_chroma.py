from chromaDB_service import collection


results = collection.get()

print("Number of documents:", len(results["documents"]))
print("Documents:")
print(results["documents"])