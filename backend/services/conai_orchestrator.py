import re
import json
import ast
import traceback
import asyncio
from typing import AsyncGenerator, Dict, List, Tuple
from services import llm_service
import yaml
import os

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SYSTEM_ROLES_PATH = os.path.join(ROOT_DIR, "config", "system_roles.yaml")

# Load roles for specialized agents
SYSTEM_ROLES = {}
try:
    if os.path.exists(SYSTEM_ROLES_PATH):
        with open(SYSTEM_ROLES_PATH, "r") as f:
            SYSTEM_ROLES = yaml.safe_load(f).get("roles", {})
except Exception as e:
    print(f"[CONAI-ORCHESTRATOR] Error loading system roles: {e}")


def get_project_dir(project_id: str) -> str:
    """Gets the absolute path to the project directory on disk."""
    if not project_id:
        return ""
    return os.path.abspath(os.path.join(ROOT_DIR, "storage", "projects", project_id))


def get_workspace_tree(project_dir: str) -> str:
    """Returns a visual structure representation of all files in the project workspace."""
    if not os.path.exists(project_dir):
        return ""
    tree = []
    for root, dirs, files in os.walk(project_dir):
        # Skip standard large directories
        dirs[:] = [d for d in dirs if d not in [".git", "node_modules", "venv", "__pycache__", "build", "dist"]]
        for file in files:
            rel_path = os.path.relpath(os.path.join(root, file), project_dir)
            tree.append(f"- {rel_path}")
    return "\n".join(tree)


def check_python_syntax(code: str) -> Tuple[bool, str]:
    """Compiles Python code via abstract syntax tree (AST) parser to check for errors."""
    try:
        ast.parse(code)
        return True, "No syntax errors found."
    except SyntaxError as e:
        error_msg = f"SyntaxError on line {e.lineno}, column {e.offset}: {e.msg}\nCode context: {e.text.strip() if e.text else ''}"
        return False, error_msg
    except Exception as e:
        return False, str(e)


class CONAIOrchestrator:
    def __init__(self):
        # Models configuration matching the SVG recommendations & locally installed models
        self.supervisor_model = "deepseek-r1:14b"
        self.agent_models = {
            "frontend": "qwen2.5-coder:14b",
            "backend": "deepseek-coder-v2:16b",
            "db": "phi4:14b",
            "domain": "llama3:latest"
        }

    async def orchestrate(
        self,
        user_query: str,
        conversation_id: str,
        project_id: str,
        context_text: str,
        project_context: str,
        history_messages: list
    ) -> AsyncGenerator[str, None]:
        
        project_dir = get_project_dir(project_id)
        workspace_tree = ""
        
        # Step 1: Repository Awareness (Index project workspace directory)
        if project_dir and os.path.exists(project_dir):
            workspace_tree = get_workspace_tree(project_dir)
            yield f"📁 **[Repository Awareness]** *Indexed project workspace: found {len(workspace_tree.splitlines())} files.*\n"
            
        yield "🧠 **[CON-AI Supervisor Layer]** *Analyzing query and drafting Multi-Agent Execution Plan using DeepSeek-R1...*\n\n"
        
        # Assemble planning system prompt
        planning_sys = (
            "You are the CON-AI Supervisor Agent. Your job is to orchestrate and route the user's request to specialized agents.\n"
            "CON-AI Specialized Agents:\n"
            "- frontend: Specialized in UI, React, CSS, HTML. (Model: qwen2.5-coder:14b)\n"
            "- backend: Specialized in Python, FastAPI, API design, core logic. (Model: deepseek-coder-v2:16b)\n"
            "- db: Specialized in SQL, PostgreSQL, pgvector, queries. (Model: phi4:14b)\n"
            "- domain: Specialized in general business logic, algorithms. (Model: llama3:latest)\n\n"
        )
        
        if workspace_tree:
            planning_sys += f"CURRENT PROJECT WORKSPACE TREE:\n{workspace_tree}\n\n"
            
        planning_sys += (
            "Analyze the user query and breakdown the execution steps. You MUST output your plan after your reasoning inside an XML `<plan>` block, like this:\n"
            "<plan>\n"
            "  <agent name=\"frontend\">Describe the frontend/UI task here. (Or write 'NONE' if not needed)</agent>\n"
            "  <agent name=\"backend\">Describe the backend/API task here. (Or write 'NONE' if not needed)</agent>\n"
            "  <agent name=\"db\">Describe the database/SQL task here. (Or write 'NONE' if not needed)</agent>\n"
            "  <agent name=\"domain\">Describe the domain/business logic task here. (Or write 'NONE' if not needed)</agent>\n"
            "</plan>\n\n"
            "If the user is having a general conversational chat, just delegate to 'domain' and set others to 'NONE'.\n"
        )
        
        # Build messages for Supervisor planning
        planning_messages = [{"role": "system", "content": planning_sys}]
        
        # Add history
        for msg in history_messages[-6:]:
            planning_messages.append({"role": msg.role, "content": msg.content})
            
        planning_messages.append({"role": "user", "content": user_query})
        
        # Stream the supervisor planning phase (including R1 thinking blocks)
        supervisor_plan_response = ""
        in_thinking = False
        
        async for chunk in llm_service.llm_service.generate_response(self.supervisor_model, planning_messages, stream=True):
            supervisor_plan_response += chunk
            
            # Highlight R1 thinking block nicely
            if "<think>" in chunk:
                in_thinking = True
                yield "\n> *Thinking Deeply...*\n> "
                chunk = chunk.replace("<think>", "")
            if "</think>" in chunk:
                in_thinking = False
                yield "\n\n📋 **Execution Plan Formulated:**\n"
                chunk = chunk.replace("</think>", "")
                
            if in_thinking:
                # Format thinking blocks as blockquotes
                formatted = chunk.replace("\n", "\n> ")
                yield formatted
            else:
                yield chunk
                
        # Parse the plan to identify active agents and their tasks
        tasks = self._parse_plan(supervisor_plan_response)
        
        active_agents = [name for name, task in tasks.items() if task and "none" not in task.lower()]
        
        if not active_agents:
            tasks["domain"] = user_query
            active_agents = ["domain"]
            
        yield f"\n\n🤖 **Active Specialized Agents:** {', '.join([f'`{a.upper()}`' for a in active_agents])}\n"
        
        # Execute each active agent
        agent_outputs = {}
        for agent_name in active_agents:
            agent_task = tasks[agent_name]
            agent_model = self.agent_models.get(agent_name, "llama3:latest")
            
            yield f"\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n⚙️ **Executing {agent_name.upper()} Agent** ({agent_model})...\n*Task:* {agent_task}\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            
            # Retrieve role instructions
            role_instructions = SYSTEM_ROLES.get(agent_name, "You are a specialized agent.")
            
            # Prepare agent context
            agent_sys_prompt = (
                f"{role_instructions}\n\n"
                f"You are executing a sub-task on behalf of the CON-AI Supervisor.\n"
                f"Your assigned sub-task: {agent_task}\n\n"
            )
            
            if workspace_tree:
                agent_sys_prompt += f"Project Files structure:\n{workspace_tree}\n\n"
                
            if context_text or project_context:
                agent_sys_prompt += "\nContext retrieved for query:\n"
                if context_text:
                    agent_sys_prompt += f"\nFile context:\n{context_text}\n"
                if project_context:
                    agent_sys_prompt += f"\nProject context:\n{project_context}\n"
            
            agent_messages = [
                {"role": "system", "content": agent_sys_prompt},
                {"role": "user", "content": f"Execute the sub-task: {agent_task}"}
            ]
            
            agent_response = ""
            async for chunk in llm_service.llm_service.generate_response(agent_model, agent_messages, stream=True):
                agent_response += chunk
                yield chunk
                
            # Self-Repair Loop
            # If agent yields code, let's validate and correct it automatically
            code_blocks = re.findall(r"```python\n(.*?)\n```", agent_response, re.DOTALL | re.IGNORECASE)
            if code_blocks and agent_name in ["backend", "domain"]:
                yield f"\n\n🛠️ **[Code Validator]** *Validating Python code generated by {agent_name.upper()}...*\n"
                
                attempt = 1
                max_attempts = 3
                current_code = code_blocks[0]
                
                while attempt <= max_attempts:
                    is_valid, error_msg = check_python_syntax(current_code)
                    if is_valid:
                        yield f"✅ **[Self-Repair] Attempt {attempt} Passed!** Code compiled successfully with 0 errors.\n"
                        break
                    else:
                        yield f"⚠️ **[Self-Repair] Attempt {attempt} Failed!** Syntax error found:\n```\n{error_msg}\n```\n🔄 *Invoking Self-Repair Loop... Correcting errors...*\n\n"
                        
                        repair_prompt = (
                            f"You generated Python code that has syntax/compilation errors:\n\n"
                            f"ERROR:\n{error_msg}\n\n"
                            f"ORIGINAL CODE:\n```python\n{current_code}\n```\n\n"
                            f"Please provide the complete, fully corrected Python code block. Ensure all parentheses, indentations, and imports are valid."
                        )
                        
                        repair_messages = [
                            {"role": "system", "content": role_instructions},
                            {"role": "user", "content": repair_prompt}
                        ]
                        
                        repaired_response = ""
                        async for chunk in llm_service.llm_service.generate_response(agent_model, repair_messages, stream=True):
                            repaired_response += chunk
                            yield chunk
                            
                        # Extract the repaired code
                        repaired_blocks = re.findall(r"```python\n(.*?)\n```", repaired_response, re.DOTALL | re.IGNORECASE)
                        if repaired_blocks:
                            current_code = repaired_blocks[0]
                            agent_response = repaired_response
                        else:
                            current_code = repaired_response
                            
                        attempt += 1
                        
            agent_outputs[agent_name] = agent_response
            yield "\n"
            
        # Step 5: Supervisor aggregates, validates, and merges outputs
        yield "\n🔍 **[Supervisor Layer]** *Merging agent outputs, performing consistency check, and finalizing solution...*\n\n"
        
        aggregation_sys = (
            "You are the CON-AI Supervisor Agent. Gather all agent outputs, validate them, ensure high quality, "
            "check consistency across components, and compile the final synthesized solution for the user.\n\n"
            "Format the output beautifully and professionally. Acknowledge the contributions of each agent."
        )
        
        # Build aggregation input
        aggregation_input = f"User Request: {user_query}\n\n"
        for name, output in agent_outputs.items():
            aggregation_input += f"--- {name.upper()} AGENT OUTPUT ---\n{output}\n\n"
            
        aggregation_messages = [
            {"role": "system", "content": aggregation_sys},
            {"role": "user", "content": aggregation_input}
        ]
        
        # Stream the final validation & aggregation
        async for chunk in llm_service.llm_service.generate_response(self.supervisor_model, aggregation_messages, stream=True):
            yield chunk

    def _parse_plan(self, text: str) -> Dict[str, str]:
        tasks = {
            "frontend": "",
            "backend": "",
            "db": "",
            "domain": ""
        }
        
        # Match <agent name="...">...</agent> tags
        pattern = re.compile(r'<agent\s+name="([^"]+)"\s*>(.*?)</agent>', re.DOTALL | re.IGNORECASE)
        matches = pattern.findall(text)
        
        for name, content in matches:
            clean_name = name.lower().strip()
            if clean_name in tasks:
                tasks[clean_name] = content.strip()
                
        # Fallback to plain text search if XML tags are missing
        if not any(tasks.values()):
            for name in tasks.keys():
                # Look for patterns like "- Frontend:" or "- DB:"
                match = re.search(fr'(?:-|\*)\s*{name}\s*:\s*(.*?)(?=\n(?:-|\*)\s*\w+\s*:|$)', text, re.IGNORECASE | re.DOTALL)
                if match:
                    tasks[name] = match.group(1).strip()
                    
        return tasks

conai_orchestrator = CONAIOrchestrator()
