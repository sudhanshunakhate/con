import re
import os
import yaml
import urllib.request
import json
from typing import Dict, List, Tuple, Any

# Root directory detection
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SYSTEM_RULES_PATH = os.path.join(ROOT_DIR, "config", "system_rules.yaml")
SYSTEM_ROLES_PATH = os.path.join(ROOT_DIR, "config", "system_roles.yaml")

# Cache prompts on import
SYSTEM_RULES = {}
SYSTEM_ROLES = {}

try:
    if os.path.exists(SYSTEM_RULES_PATH):
        with open(SYSTEM_RULES_PATH, "r") as f:
            SYSTEM_RULES = yaml.safe_load(f)
    if os.path.exists(SYSTEM_ROLES_PATH):
        with open(SYSTEM_ROLES_PATH, "r") as f:
            SYSTEM_ROLES = yaml.safe_load(f)
except Exception as e:
    print(f"[INTENT-ROUTER] Error loading rules/roles: {e}")


def classify_query(query: str) -> str:
    """
    Analyzes user query and classifies it into a domain.
    Returns: 'frontend', 'backend', 'database', 'devops', 'qa', 'general', or 'out_of_domain'.
    """
    q = query.lower().strip()

    # 1. Casual Greetings & Basic Self-Identification
    if q in ["hi", "hello", "hey", "hola", "greetings", "good morning", "good afternoon", "good evening"]:
        return "general"
    
    # 2. Casual / Basic Math Questions (e.g. "2+6", "what is 6+2", "9 * 3")
    # Using a clean regex for simple arithmetic equations
    math_pattern = r'^(\d+)\s*([\+\-\*\/])\s*(\d+)$'
    math_words_pattern = r'^(what is|calculate|solve|compute)?\s*\d+\s*([\+\-\*\/]|plus|minus|times|multiplied by|divided by)\s*\d+\??$'
    if re.match(math_pattern, q) or re.match(math_words_pattern, q):
        return "general"

    # 3. Broad Out-of-Domain Detection
    # If the user asks about unrelated non-technical fields (cooking, travel, history, movies, sports, finance, medical)
    out_of_domain_keywords = [
        "recipe", "pasta", "cook", "pizza", "hotel", "flight", "travel", "movie", "song", "actor", "sports",
        "football", "cricket", "doctor", "medicine", "symptoms", "stock market", "investing", "weather",
        "climate", "history of the world", "president of", "capital of", "who is ", "who was ", "alexander the great",
        "tell me about", "history"
    ]
    if any(k in q for k in out_of_domain_keywords):
        return "out_of_domain"

    # 4. Technical Domain - Frontend UI/UX
    frontend_keywords = [
        "html", "css", "react", "angular", "vue", "typescript", "javascript", "js", "ts", "jsx", "tsx",
        "component", "ui", "ux", "style", "design", "flexbox", "grid", "bootstrap", "tailwind",
        "button", "form", "input", "dropdown", "modal", "scrolling", "pagination", "theme", "light theme"
    ]
    if any(k in q for k in frontend_keywords):
        return "frontend"

    # 5. Technical Domain - Database / SQL / pgvector
    database_keywords = [
        "sql", "postgres", "mysql", "oracle", "db", "database", "mongodb", "chroma", "vector", "table",
        "index", "query", "select", "insert", "join", "migration", "flyway", "liquibase", "alembic",
        "pgvector", "hnsw", "ivfflat", "embedding"
    ]
    if any(k in q for k in database_keywords):
        return "database"

    # 6. Technical Domain - DevOps & Infrastructure
    devops_keywords = [
        "kubernetes", "k8s", "docker", "ci", "cd", "pipeline", "gitlab", "nginx", "zabbix", "grafana",
        "devops", "deploy", "server", "tomcat", "yaml", "helm", "k9s"
    ]
    if any(k in q for k in devops_keywords):
        return "devops"

    # 7. Technical Domain - QA & Testing
    qa_keywords = [
        "test", "selenium", "pytest", "webdriver", "testng", "postman", "newman", "assert",
        "assertion", "junit", "mock", "wiremock"
    ]
    if any(k in q for k in qa_keywords):
        return "qa"

    # 8. Technical Domain - Backend (Java, Python, Spring Boot, FastAPI, etc.)
    backend_keywords = [
        "java", "spring", "boot", "python", "fastapi", "flask", "django", "api", "rest", "controller",
        "hibernate", "jpa", "maven", "gradle", "dependency", "multithreading", "thread", "concurrency"
    ]
    if any(k in q for k in backend_keywords):
        return "backend"

    # Default to general for conversational chat or broad programmer queries
    return "general"


def get_optimal_model(role: str) -> str:
    """
    Determines the best available model for a given role based on model specialties.
    """
    role_to_model = {
        "frontend": "qwen2.5-coder:14b",
        "backend": "deepseek-coder-v2:16b",
        "database": "phi4:14b",
        "devops": "mistral:7b-instruct-v0.3-q4_0",
        "qa": "deepseek-r1:14b",
        "general": "llama3:latest",
        "out_of_domain": "llama3:latest"
    }
    return role_to_model.get(role, "llama3:latest")


def get_currently_loaded_models() -> List[str]:
    """
    Queries local Ollama api_jsonrpc or api/ps to check currently loaded models in GPU/VRAM.
    Returns list of loaded model names.
    """
    try:
        req = urllib.request.Request("http://localhost:11434/api/ps")
        with urllib.request.urlopen(req, timeout=1.0) as response:
            data = json.loads(response.read().decode())
            models = [m.get("name") for m in data.get("models", [])]
            return models
    except Exception:
        # Fallback if Ollama API times out or is offline during check
        return []


def route_model_and_prompt(user_query: str, requested_model: str) -> Tuple[str, str, str]:
    """
    Orchestrates the dynamic intent routing and prompt stacking.
    
    Returns:
        tuple containing:
        - final_model (str): The chosen model to invoke (either requested_model or optimal_model).
        - system_prompt (str): The beautifully assembled modular system prompt.
        - routing_message (str): A message for the user if the model was automatically shifted.
    """
    # 1. Classify intent
    role = classify_query(user_query)
    optimal_model = get_optimal_model(role)
    
    # 2. Dynamic Model Shifting Logic
    final_model = requested_model
    routing_message = ""
    
    # Check if a model shift is beneficial
    # If the user asked a technical question using a generic fallback model, we shift to the optimized one.
    if role in ["frontend", "backend", "database"] and requested_model in ["llama3:latest", "mistral:7b-instruct-v0.3-q4_0", "obulanik/Glm5.1:latest"]:
        # Only shift if optimal_model is loaded or VRAM permits
        loaded_models = get_currently_loaded_models()
        
        # If optimal model is already hot in VRAM, or we decide to enforce optimal quality
        final_model = optimal_model
        routing_message = f"*(System auto-routed query to specialized model `{final_model}` for `{role}` optimization...)*\n\n"
    
    # Special: For casual/general questions like math "2+6", if the requested model is a massive reasoning model
    # (which gets hyper-vigilant and has long load times), we shift down to a lightweight fallback model.
    if role == "general" and "r1" in requested_model.lower():
        final_model = "llama3:latest"
        routing_message = f"*(Lightweight fallback model `{final_model}` loaded for fast conversational reasoning...)*\n\n"

    # 3. Assemble Stacked Prompt
    global_rules = SYSTEM_RULES.get("global_rules", "")
    model_guardrail = SYSTEM_RULES.get("model_guardrails", {}).get(final_model, "")
    role_prompt = SYSTEM_ROLES.get("roles", {}).get(role, "")

    # Crucial Guardrail Optimization:
    # If role is 'general' or 'out_of_domain', we BYPASS the strict rules entirely!
    # This prevents hyper-vigilance/safety over-refusals on simple questions.
    if role in ["general", "out_of_domain"]:
        system_prompt = role_prompt
    else:
        # Stack rules + guardrails + technical role prompt
        system_prompt = f"{global_rules}\n\n"
        if model_guardrail:
            system_prompt += f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nSPECIFIC GUARDRAILS FOR {final_model.upper()}\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n{model_guardrail}\n\n"
        system_prompt += f"{role_prompt}"

    return final_model, system_prompt, routing_message
