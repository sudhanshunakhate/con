import os
import uuid
from typing import List
from langchain_community.document_loaders import (
    PyPDFLoader, 
    Docx2txtLoader, 
    TextLoader, 
    UnstructuredFileLoader,
    CSVLoader,
    UnstructuredExcelLoader,
    UnstructuredPowerPointLoader
)
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import OllamaEmbeddings

class RAGService:
    def __init__(self):
        self.persist_directory = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../database/storage/chroma"))
        self.embeddings = OllamaEmbeddings(model="mxbai-embed-large:latest")
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=100
        )
        self.vector_store = Chroma(
            persist_directory=self.persist_directory,
            embedding_function=self.embeddings
        )

    async def process_file(self, file_path: str, conversation_id: str):
        file_ext = os.path.splitext(file_path)[1].lower()
        documents = []
        
        try:
            if file_ext == ".pdf":
                loader = PyPDFLoader(file_path)
                documents = loader.load()
            elif file_ext == ".docx":
                loader = Docx2txtLoader(file_path)
                documents = loader.load()
            elif file_ext == ".csv":
                loader = CSVLoader(file_path)
                documents = loader.load()
            elif file_ext in [".xls", ".xlsx"]:
                import pandas as pd
                df = pd.read_excel(file_path)
                # Convert dataframe to a readable string format
                content = df.to_string(index=False)
                documents = [Document(page_content=content, metadata={"source": file_path})]
            elif file_ext == ".pptx":
                loader = UnstructuredPowerPointLoader(file_path)
                documents = loader.load()
            elif file_ext in [".txt", ".md", ".py", ".js", ".ts", ".tsx", ".css", ".json"]:
                loader = TextLoader(file_path)
                documents = loader.load()
            elif file_ext in [".png", ".jpg", ".jpeg", ".bmp", ".tiff"]:
                from PIL import Image, ImageEnhance
                import pytesseract
                # Attempt OCR with high-quality pre-processing optimized for screenshots/code/text
                try:
                    img = Image.open(file_path)
                    
                    # Convert to grayscale
                    img_gray = img.convert('L')
                    
                    # Upscale by 2x if resolution is small to improve character recognition
                    w, h = img_gray.size
                    if w < 2000:
                        img_processed = img_gray.resize((w * 2, h * 2), Image.Resampling.LANCZOS)
                    else:
                        img_processed = img_gray
                        
                    # Boost contrast to make text stand out against backgrounds
                    enhancer = ImageEnhance.Contrast(img_processed)
                    img_processed = enhancer.enhance(2.0)
                    
                    # Run tesseract OCR with default automatic page segmentation (psm 3)
                    text = pytesseract.image_to_string(img_processed, config='--psm 3')
                    
                    if text.strip():
                        documents = [Document(page_content=text, metadata={"source": file_path})]
                    else:
                        documents = []
                except Exception as e:
                    print(f"OCR failed for {file_path}: {e}")
                    documents = []
            else:
                loader = UnstructuredFileLoader(file_path)
                documents = loader.load()
        except Exception as e:
            print(f"Error loading file {file_path}: {e}")
            return False
        chunks = self.text_splitter.split_documents(documents)
        
        # Add metadata
        for chunk in chunks:
            chunk.metadata["conversation_id"] = conversation_id
            chunk.metadata["source"] = os.path.basename(file_path)
            
        self.vector_store.add_documents(chunks)
        return True

    def query(self, text: str, conversation_id: str, k: int = 8):
        # Truncate text for semantic query to prevent embedding model overload or timeouts
        search_query = text
        words = text.split()
        if len(words) > 100:
            search_query = " ".join(words[:100])
            
        results = []
        try:
            # 1. Try semantic search
            results = self.vector_store.similarity_search(
                search_query, 
                k=k, 
                filter={"conversation_id": conversation_id}
            )
        except Exception as e:
            print(f"[RAG] Semantic search failed gracefully: {e}")
        
        # 2. If no results (semantic search failed), grab the most recent chunks for this conversation
        if not results:
            try:
                data = self.vector_store.get(where={"conversation_id": conversation_id}, limit=k)
                if data and data['documents']:
                    results = [Document(page_content=content, metadata=metadata) 
                               for content, metadata in zip(data['documents'], data['metadatas'])]
            except Exception as e:
                print(f"Fallback retrieval failed: {e}")
                
        return results

rag_service = RAGService()
