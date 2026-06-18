import ollama
import json
import asyncio
from typing import AsyncGenerator

class LLMService:
    def __init__(self):
        self.client = ollama.AsyncClient(timeout=300.0)

    async def get_available_models(self):
        response = await self.client.list()
        models_data = response.get('models', [])
        # Normalize to ensure 'name' field exists for frontend, and exclude embedding/guardrail/vision models
        filtered_models = [{
            "name": "conai-orchestrator",
            "details": {"parameter_size": "Multi-Agent"}
        }]
        for m in models_data:
            name = m.get('model', m.get('name'))
            if name in ["bge-m3:latest", "mxbai-embed-large:latest"] or "guard" in name.lower() or "vl" in name.lower():
                continue
            filtered_models.append({
                "name": name,
                "details": m.get('details')
            })
        return filtered_models

    async def generate_response(self, model: str, messages: list, stream: bool = True) -> AsyncGenerator[str, None]:
        # VRAM and context optimization matching 16GB VRAM guidelines
        lower_model = model.lower()
        
        # Default highly optimized parameters to prevent VRAM overflow
        options = {
            "num_thread": 4,      # limit threads to prevent CPU spikes
            "temperature": 0.7,   # default temperature for general chat
            "num_ctx": 4096,      # bound context to 4k for high efficiency
            "num_predict": 1024,  # limit max output tokens
        }
        
        # Grounded reasoning model optimizations (Phi-4, DeepSeek, Qwen Coder, Gemma 2, GLM 5.1, Llama 3, Mistral)
        if any(x in lower_model for x in ["phi4", "phi-4", "deepseek", "coder", "gemma", "glm", "llama", "mistral"]):
            options["temperature"] = 0.2     # lower temperature for strict factual grounding and reasoning
            options["num_ctx"] = 9192        # increase context window for deep workspace indexing & chat history
            options["num_predict"] = 3560     # increase output length to allow complete, non-truncated file outputs
        
        # Vision-Language (VL) model optimizations
        if "vl" in lower_model:
            options["temperature"] = 0.1     # lower temperature for precision in visual OCR and debugging
            options["num_ctx"] = 8192        # high context size for image embeddings
            options["num_predict"] = 2048
        
        # Extremely deterministic & ultra-fast options for safety classifier models (llama-guard3)
        if "guard" in lower_model:
            options["temperature"] = 0.0     # completely deterministic
            options["num_ctx"] = 5096        # context bound
            options["num_predict"] = 20      # extremely short responses (e.g., 'safe' or 'unsafe\nS1')

        # For VL models, avoid passing custom options to prevent Ollama empty stream bugs
        chat_kwargs = {
            "model": model,
            "messages": messages,
        }
        if "vl" not in lower_model:
            chat_kwargs["options"] = options

        if stream:
            async for chunk in await self.client.chat(
                stream=True,
                **chat_kwargs
            ):
                if 'message' in chunk:
                    yield chunk['message']['content']
        else:
            response = await self.client.chat(
                stream=False,
                **chat_kwargs
            )
            yield response['message']['content']

    async def check_query_safety(self, query: str) -> dict:
        """
        Bypassed/Disabled Llama Guard 3. Always returns safe.
        """
        return {"safe": True}

llm_service = LLMService()
