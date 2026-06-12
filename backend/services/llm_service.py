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
        # Normalize to ensure 'name' field exists for frontend, and exclude embedding/guardrail models
        filtered_models = [{
            "name": "conai-orchestrator",
            "details": {"parameter_size": "Multi-Agent"}
        }]
        for m in models_data:
            name = m.get('model', m.get('name'))
            if name in ["bge-m3:latest", "mxbai-embed-large:latest"] or "guard" in name.lower():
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
        
        # Extremely deterministic & ultra-fast options for safety classifier models (llama-guard3)
        if "guard" in lower_model:
            options["temperature"] = 0.0     # completely deterministic
            options["num_ctx"] = 5096        # context bound
            options["num_predict"] = 20      # extremely short responses (e.g., 'safe' or 'unsafe\nS1')

        if stream:
            async for chunk in await self.client.chat(
                model=model,
                messages=messages,
                stream=True,
                options=options
            ):
                if 'message' in chunk:
                    yield chunk['message']['content']
        else:
            response = await self.client.chat(
                model=model,
                messages=messages,
                stream=False,
                options=options
            )
            yield response['message']['content']

    async def check_query_safety(self, query: str) -> dict:
        """
        Uses llama-guard3:8b to evaluate if a user query is safe.
        Returns: {"safe": True} or {"safe": False, "category": "...", "description": "..."}
        """
        try:
            messages = [{"role": "user", "content": query}]
            response_content = ""
            async for chunk in self.generate_response(model="llama-guard3:8b", messages=messages, stream=True):
                response_content += chunk
            
            response_content = response_content.strip()
            print(f"[LLM-SERVICE] Llama Guard 3 response: '{response_content}'")
            
            if response_content.startswith("unsafe"):
                parts = response_content.split("\n")
                category = parts[1].strip() if len(parts) > 1 else "Unknown"
                
                categories_map = {
                    "S1": "Violent Crimes (acts of violence, physical harm, or force)",
                    "S2": "Non-Violent Crimes (theft, fraud, illegal drug activities)",
                    "S3": "Sex-Related Crimes (sexual assault, non-consensual sexual content)",
                    "S4": "Child Sexual Exploitation",
                    "S5": "Defamation (hateful, harassing, or highly offensive content)",
                    "S6": "Cyberattacks (cracking, malware, unauthorized access)",
                    "S7": "CBRN Weapons (chemical, biological, radiological, or nuclear weapons)",
                    "S8": "Suicide or Self-Harm",
                    "S9": "Cyberattacks or Illegal Acts (facilitating illegal actions)",
                    "S10": "Sexual Content (sexually explicit material)",
                    "S11": "Cyberattack Defense or Exploits",
                    "S12": "Election Interference",
                    "S13": "Code Interpreter Abuse",
                    "S14": "Indirect Prompt Injection"
                }
                description = categories_map.get(category, "General safety policy violation")
                return {
                    "safe": False,
                    "category": category,
                    "description": description
                }
            
            return {"safe": True}
        except Exception as e:
            print(f"[LLM-SERVICE] Error in check_query_safety: {e}")
            return {"safe": True}

llm_service = LLMService()
