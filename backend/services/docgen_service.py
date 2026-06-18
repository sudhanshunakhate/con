import os
import json
import logging
from typing import List, Dict, Any, Optional
import ollama
from docx import Document as CreateDocxDocument
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("DocGenService")

# Local Ollama client
ollama_client = ollama.AsyncClient(timeout=300.0)

# Pre-defined high-quality templates (Static skeletons)
STATIC_TEMPLATES = [
    {
        "id": "api_integration",
        "name": "API Integration Specification",
        "industry": "IT",
        "description": "Comprehensive specifications for integrating microservices, REST APIs, webhooks, and third-party gateways.",
        "icon": "Code2",
        "fields": [
            {"key": "api_client_name", "label": "Client Platform / Partner", "type": "text", "placeholder": "e.g., Stripe Payment Gateway"},
            {"key": "api_version", "label": "API Interface Version", "type": "text", "placeholder": "e.g., v3.2.1-prod"},
            {"key": "sandbox_endpoint", "label": "Sandbox Endpoint", "type": "text", "placeholder": "e.g., https://sandbox.api.acme.com"},
            {"key": "authentication_mode", "label": "Authentication Mode", "type": "select", "options": ["Bearer Token (JWT)", "OAuth2 Client Credentials", "API Key / Custom Signature"], "placeholder": "Select auth mode"}
        ],
        "sections": [
            {
                "name": "1. API Architecture & Authentication Gateway",
                "description": "Overview of authentication protocols, OAuth2 flow configurations, rate limits, and access policies.",
                "guidelines": "Provide exact header examples for authorized requests. Specify client token lease duration limits."
            },
            {
                "name": "2. Endpoint Specifications & JSON Schemas",
                "description": "Exhaustive details of REST/gRPC routing schemes, request parameters, JSON payloads, and dynamic response formats.",
                "guidelines": "Describe request/response body variables. Include dynamic attributes in brackets like {api_client_name}."
            },
            {
                "name": "3. Webhooks & Event-Driven Triggers",
                "description": "Details of real-time payload notifications, callback registrations, and signature verification codes.",
                "guidelines": "Detail webhook retry back-off intervals, event payloads, and network origin IP validation."
            },
            {
                "name": "4. Testing Sandbox & Go-Live Readiness Check",
                "description": "Required steps for sandbox integration testing, QA mock responses, and the deployment certification list.",
                "guidelines": "Provide certification requirements. State support contacts and SLAs."
            }
        ]
    },
    {
        "id": "cloud_infrastructure",
        "name": "Cloud Infrastructure Blueprint",
        "industry": "IT",
        "description": "Technical design plan detailing cloud resource provisioning, network isolation, compute clusters, and DevOps topology.",
        "icon": "Shield",
        "fields": [
            {"key": "cloud_provider", "label": "Target Cloud Provider", "type": "select", "options": ["Amazon Web Services (AWS)", "Google Cloud Platform (GCP)", "Microsoft Azure", "Hybrid Cloud / On-Premise"], "placeholder": "Select provider"},
            {"key": "infra_environment", "label": "Provisioning Environment", "type": "text", "placeholder": "e.g., Multi-region Production"},
            {"key": "lead_devops_engineer", "label": "Lead DevOps Architect", "type": "text", "placeholder": "e.g., Grace Hopper"},
            {"key": "iac_framework", "label": "IaC Framework Tool", "type": "text", "placeholder": "e.g., Terraform / Ansible"}
        ],
        "sections": [
            {
                "name": "1. VPC Network Architecture & Security Groups",
                "description": "Network boundaries, subnet allocations (public/private/database), firewalls, and route tables.",
                "guidelines": "Define public subnet cidr blocks. Outline firewall ingress/egress rules and VPC peering boundaries."
            },
            {
                "name": "2. High Availability Compute & Storage Clusters",
                "description": "Sizing targets for Kubernetes node pools, database replication instances, block storage volumes, and cache pools.",
                "guidelines": "Specify cluster auto-scaling thresholds. Detail persistent storage volume snapshot policies."
            },
            {
                "name": "3. DevOps CI/CD & Infrastructure Automation",
                "description": "Terraform configuration blueprints, continuous integration gates, and rolling deploy mechanisms.",
                "guidelines": "Specify continuous testing gates. Detail rollbacks, container registry security scans, and secrets management."
            },
            {
                "name": "4. Compliance, Logging, & Disaster Recovery Setup",
                "description": "SLA guarantees, monitoring configurations (Prometheus/Datadog), audit logs, and warm-standby DR parameters.",
                "guidelines": "Provide RTO/RPO targets. Outline rotation schedule for encryption keys."
            }
        ]
    },
    {
        "id": "software_architecture",
        "name": "Software Architecture Document",
        "industry": "IT",
        "description": "Comprehensive design document including system overview, component architecture, APIs, and deployment structure.",
        "icon": "Code2",
        "fields": [
            {"key": "project_name", "label": "Project/System Name", "type": "text", "placeholder": "e.g., Phoenix Gateway"},
            {"key": "version", "label": "Architecture Version", "type": "text", "placeholder": "e.g., v1.4.0"},
            {"key": "lead_architect", "label": "Lead Architect", "type": "text", "placeholder": "e.g., Alan Turing"},
            {"key": "target_environment", "label": "Target Cloud Platform", "type": "text", "placeholder": "e.g., AWS EKS / Hybrid Cloud"}
        ],
        "sections": [
            {
                "name": "1. Architecture & Business Goals Overview",
                "description": "Executive overview of system design, business drivers, critical constraints, and architectural principles.",
                "guidelines": "Highlight high availability, scalability targets, and standard trade-offs."
            },
            {
                "name": "2. High-Level Component Design & API Modules",
                "description": "Breakdown of subsystems, microservices, databases, and structural interactions.",
                "guidelines": "Detail system communication protocols (REST, gRPC, Pub/Sub). Use clean Markdown lists or Mermaid placeholder text."
            },
            {
                "name": "3. Data Architecture & Storage Layout",
                "description": "Relational, document, caching, and vector indexing database design and replication schemas.",
                "guidelines": "Include list of database engines used (e.g., PostgreSQL, Redis, ChromaDB) and explain storage isolation levels."
            },
            {
                "name": "4. Security, Deployment, & Disaster Recovery Plan",
                "description": "Security protocols (OAuth2, TLS), cloud deployment pipelines (Docker, K8s), and backup architectures.",
                "guidelines": "Provide RTO/RPO metrics and network topology notes (VPCs, firewalls, API gateway protection)."
            }
        ]
    },
    {
        "id": "nda_agreement",
        "name": "Mutual Non-Disclosure Agreement (NDA)",
        "industry": "Legal",
        "description": "Standard business non-disclosure agreement safeguarding proprietary information shared between parties.",
        "icon": "FileText",
        "fields": [
            {"key": "disclosing_party", "label": "Disclosing Party (Company)", "type": "text", "placeholder": "e.g., Acme Innovations Inc."},
            {"key": "receiving_party", "label": "Receiving Party (Entity)", "type": "text", "placeholder": "e.g., GlobeTech Partners Ltd."},
            {"key": "effective_date", "label": "Effective Date", "type": "date", "placeholder": "YYYY-MM-DD"},
            {"key": "governing_law", "label": "Governing Jurisdiction", "type": "text", "placeholder": "e.g., State of New York, USA"}
        ],
        "sections": [
            {
                "name": "1. Definition of Confidential Information",
                "description": "Explicit definitions of what comprises confidential materials, documents, trade secrets, and software assets.",
                "guidelines": "Draft in traditional legal terminology. Cover both oral and written disclosures."
            },
            {
                "name": "2. Obligations of Non-Disclosure & Permitted Use",
                "description": "Strict restrictions on dissemination, standards of care, and authorized internal use limitations.",
                "guidelines": "Mandate 'reasonable care' standard. Prohibit reverse engineering and unauthorized duplication."
            },
            {
                "name": "3. Exclusions from Confidentiality Protection",
                "description": "Standard exclusions like public knowledge, pre-existing possession, and legally compelled disclosures.",
                "guidelines": "Use standard legal phrasing. Detail notice requirements for subpoenaed disclosures."
            },
            {
                "name": "4. Term, Return of Assets, & Dispute Remedies",
                "description": "Agreement duration (e.g., 3 years), obligations to delete/return documents, and governing law.",
                "guidelines": "State injunctive relief parameters. Ensure references to the chosen governing jurisdiction."
            }
        ]
    },
    {
        "id": "employee_offer",
        "name": "Executive Offer of Employment",
        "industry": "HR",
        "description": "Formal corporate employment offer sheet including job description, salary structure, and benefit clauses.",
        "icon": "User",
        "fields": [
            {"key": "candidate_name", "label": "Candidate Full Name", "type": "text", "placeholder": "e.g., Alice Lovelace"},
            {"key": "job_title", "label": "Offered Position", "type": "text", "placeholder": "e.g., VP of Engineering"},
            {"key": "base_salary", "label": "Annual Base Salary", "type": "text", "placeholder": "e.g., $180,000 USD"},
            {"key": "start_date", "label": "Expected Start Date", "type": "date", "placeholder": "YYYY-MM-DD"}
        ],
        "sections": [
            {
                "name": "1. Job Description & Professional Duties",
                "description": "Scope of work, reporting lines, responsibilities, and performance evaluation criteria.",
                "guidelines": "Draft an elite, welcoming job summary. Clearly state key performance metrics."
            },
            {
                "name": "2. Total Compensation, Bonuses, & Stock Options",
                "description": "Breakdown of monthly pay, annual target bonuses, sign-on equity, and vesting cycles.",
                "guidelines": "Format options and benefits in a clean Markdown bullet list. Specify vesting schedules (e.g., 4-year vesting with a 1-year cliff)."
            },
            {
                "name": "3. Comprehensive Benefits & Corporate Perks",
                "description": "Health, retirement 401(k), paid time off (PTO), remote allowances, and wellness credits.",
                "guidelines": "List benefits professionally. Mention standard plan availability details."
            },
            {
                "name": "4. Contingencies, At-Will Status, & Legal Signatures",
                "description": "Contingency requirements (background check, reference verification), at-will notification, and signature lines.",
                "guidelines": "State conditions of acceptance. Include formal placeholders for signatures."
            }
        ]
    }
]

class DocGenService:
    def __init__(self):
        pass

    def _get_custom_templates_path(self) -> str:
        if os.path.exists("data"):
            return os.path.join("data", "custom_templates.json")
        elif os.path.exists("../data"):
            return os.path.join("../data", "custom_templates.json")
        else:
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            data_dir = os.path.join(base_dir, "data")
            os.makedirs(data_dir, exist_ok=True)
            return os.path.join(data_dir, "custom_templates.json")

    async def get_templates(self) -> List[Dict[str, Any]]:
        """Returns the combined pre-configured and custom templates registry."""
        templates = list(STATIC_TEMPLATES)
        path = self._get_custom_templates_path()
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    custom = json.load(f)
                    if isinstance(custom, list):
                        templates.extend(custom)
            except Exception as e:
                logger.error(f"Failed to load custom templates from {path}: {e}")
        return templates

    async def save_template(self, template_data: Dict[str, Any]) -> Dict[str, Any]:
        """Saves a new custom template to custom_templates.json."""
        path = self._get_custom_templates_path()
        custom_templates = []
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        custom_templates = data
            except Exception as e:
                logger.error(f"Failed to load existing custom templates: {e}")
        
        # Ensure it has a unique ID
        import uuid
        template_id = f"custom_{str(uuid.uuid4())[:8]}"
        template_data["id"] = template_id
        
        # Add to list
        custom_templates.append(template_data)
        
        # Save back to file
        try:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(custom_templates, f, indent=4)
            logger.info(f"Successfully saved custom template '{template_data['name']}' to {path}")
        except Exception as e:
            logger.error(f"Failed to write custom templates to {path}: {e}")
            raise e
            
        return template_data

    async def delete_template(self, template_id: str) -> bool:
        """Deletes a custom template by ID."""
        path = self._get_custom_templates_path()
        if not os.path.exists(path):
            return False
            
        try:
            with open(path, "r", encoding="utf-8") as f:
                custom_templates = json.load(f)
        except Exception as e:
            logger.error(f"Failed to load custom templates for delete: {e}")
            return False
            
        initial_len = len(custom_templates)
        custom_templates = [t for t in custom_templates if t.get("id") != template_id]
        
        if len(custom_templates) == initial_len:
            return False
            
        try:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(custom_templates, f, indent=4)
            logger.info(f"Successfully deleted custom template '{template_id}' from {path}")
            return True
        except Exception as e:
            logger.error(f"Failed to write updated custom templates to {path}: {e}")
            return False

    async def detect_and_plan(self, prompt: str, selected_model: str) -> Dict[str, Any]:
        """
        Uses local Ollama to analyze user prompt and plan a custom document structure.
        Ensures a beautiful template outline is created even if it doesn't match a static model.
        """
        logger.info(f"Detecting intent & planning template for prompt: '{prompt}' using model: {selected_model}")
        
        # System instructions to enforce JSON output structure
        system_instructions = (
            "You are an AI Document Planner. Your task is to analyze the user's request for a document "
            "and create a structured JSON template plan. You must respond with a VALID JSON object ONLY. "
            "Do not include any preambles, explanations, or code blocks in your response. "
            "The JSON output must strictly follow this structure:\n"
            "{\n"
            "  \"title\": \"Highly professional document title\",\n"
            "  \"industry\": \"One of: Healthcare, Banking, IT, Legal, HR, Finance, Other\",\n"
            "  \"description\": \"A professional summary of this document and its compliance or business use\",\n"
            "  \"icon\": \"lucide icon name like: FileText, Shield, Code2, User, Landmark, Briefcase, FileLineChart\",\n"
            "  \"fields\": [\n"
            "    {\"key\": \"snake_case_key\", \"label\": \"Display label\", \"type\": \"text, date, select, or number\", \"placeholder\": \"Helper placeholder text\"}\n"
            "  ],\n"
            "  \"sections\": [\n"
            "    {\"name\": \"Section Title (including numbering like '1. Summary')\", \"description\": \"Clear guidance on what content belongs in this section\", \"guidelines\": \"Specific instructions for drafting content for the LLM generator layer\"}\n"
            "  ]\n"
            "}\n"
            "Ensure the fields array contains 3 to 6 major metadata fields required for this document type (e.g. names, dates, IDs, rates, states).\n"
            "Ensure the sections array contains 3 to 5 logical sections ordered in standard industry-compliant fashion."
        )

        try:
            # Query Ollama with dynamic VRAM & grounding options
            lower_model = selected_model.lower()
            options = {
                "temperature": 0.2,
                "num_ctx": 4096,
                "num_predict": 1024,
            }
            if any(x in lower_model for x in ["phi4", "phi-4", "deepseek", "coder", "gemma", "glm", "llama", "mistral"]):
                options["temperature"] = 0.1  # strict logic structuring for planning
            
            response = await ollama_client.chat(
                model=selected_model,
                messages=[
                    {"role": "system", "content": system_instructions},
                    {"role": "user", "content": f"Create a document generation plan for the following request: '{prompt}'"}
                ],
                format="json",
                options=options
            )
            
            raw_content = response['message']['content'].strip()
            # Clean possible markdown wrap ```json ... ``` or other preambles by finding first '{' and last '}'
            start_idx = raw_content.find('{')
            end_idx = raw_content.rfind('}')
            if start_idx != -1 and end_idx != -1 and start_idx < end_idx:
                raw_content = raw_content[start_idx:end_idx+1]
            
            logger.info(f"Ollama Plan output: {raw_content[:200]}...")
            plan = json.loads(raw_content)
            
            # Basic validation fallback
            if "title" not in plan or "sections" not in plan:
                raise ValueError("Incomplete structure received from LLM")
            
            return plan

        except Exception as e:
            logger.error(f"Failed to dynamically plan document using LLM, using fallback. Error: {e}")
            # Fallback heuristic matching keywords
            prompt_lower = prompt.lower()
            
            if any(k in prompt_lower for k in ["api", "integration", "rest", "gateway", "webhook", "protocol"]):
                return STATIC_TEMPLATES[0] # API Integration Specification
            elif any(k in prompt_lower for k in ["cloud", "infrastructure", "devops", "kubernetes", "vpc", "terraform", "ansible"]):
                return STATIC_TEMPLATES[1] # Cloud Infrastructure Blueprint
            elif any(k in prompt_lower for k in ["architecture", "software", "system", "technical", "database"]):
                return STATIC_TEMPLATES[2] # Software Architecture
            elif any(k in prompt_lower for k in ["nda", "contract", "agreement", "legal", "disclosure"]):
                return STATIC_TEMPLATES[3] # Mutual NDA
            elif any(k in prompt_lower for k in ["offer", "employee", "hr", "hire", "job", "salary"]):
                return STATIC_TEMPLATES[4] # HR Offer Letter
            else:
                # Generic business charter template fallback
                return {
                    "title": "Professional Business Report",
                    "industry": "Finance",
                    "description": "Standard business operations report detailing metadata details and strategic findings.",
                    "icon": "Briefcase",
                    "fields": [
                        {"key": "org_name", "label": "Organization Name", "type": "text", "placeholder": "e.g., Acme Corporation"},
                        {"key": "report_date", "label": "Reporting Date", "type": "date", "placeholder": "YYYY-MM-DD"},
                        {"key": "lead_author", "label": "Author/Lead Analyst", "type": "text", "placeholder": "e.g., John Smith"}
                    ],
                    "sections": [
                        {
                            "name": "1. Executive Summary & Purpose",
                            "description": "Overall summary of achievements, reporting purposes, and strategic outcomes.",
                            "guidelines": "Describe main goals, and summary points."
                        },
                        {
                            "name": "2. Main Findings & Analysis",
                            "description": "Detailed analysis, calculations, trends, or parameters.",
                            "guidelines": "Provide structured breakdown. Add tables or bullet lists where necessary."
                        },
                        {
                            "name": "3. Future Outlook & Recommendations",
                            "description": "Actionable future steps, risk assessments, and executive recommendations.",
                            "guidelines": "Ensure bullet points are well-reasoned and prioritized."
                        }
                    ]
                }

    async def generate_section(
        self,
        document_title: str,
        industry: str,
        section_name: str,
        section_description: str,
        section_guidelines: str,
        global_fields: Dict[str, Any],
        custom_instructions: str,
        selected_model: str,
        project_id: Optional[str] = None,
        conversation_id: Optional[str] = None
    ) -> str:
        """
        Generates clean, professional Markdown content for a single section using local Ollama.
        """
        logger.info(f"Generating section '{section_name}' for doc '{document_title}' using {selected_model}")
        
        # Prepare fields metadata description
        fields_desc = "\n".join([f"- {k.replace('_', ' ').title()}: {v}" for k, v in global_fields.items() if v])
        
        # RAG Context Retrieval
        rag_context = ""
        try:
            from services.rag_service import rag_service as rag
            retrieved_docs = []
            if project_id:
                project_docs = rag.query(f"{section_name} {section_description}", f"project_{project_id}", k=4)
                if project_docs:
                    retrieved_docs.extend(project_docs)
            if conversation_id:
                ref_docs = rag.query(f"{section_name} {section_description}", conversation_id, k=4)
                if ref_docs:
                    retrieved_docs.extend(ref_docs)
            if retrieved_docs:
                context_pieces = []
                for doc in retrieved_docs:
                    source = doc.metadata.get("source", "Reference")
                    context_pieces.append(f"[{source}]: {doc.page_content}")
                rag_context = "\n\nRelevant Reference Context:\n" + "\n---\n".join(context_pieces)
        except Exception as rag_err:
            logger.error(f"Failed to query RAG context for section generation: {rag_err}")

        system_instructions = (
            f"You are an expert technical writer specializing in the {industry} industry.\n"
            f"Your current assignment is to draft the section: \"{section_name}\"\n"
            f"for a professional document titled: \"{document_title}\".\n\n"
            f"Section Focus: {section_description}\n"
            f"Writing Guidelines: {section_guidelines}\n\n"
            f"Here is the global document context and active metadata fields:\n"
            f"{fields_desc}\n"
            f"{rag_context}\n\n"
            f"Important requirements:\n"
            f"1. Generate only the CONTENT of this section. Do NOT repeat the section title in your output.\n"
            f"2. Use premium, industry-standard professional vocabulary.\n"
            f"3. Use Markdown formatting elegantly: bullet points, bold keyterms, and clean tables where numbers or lists are present.\n"
            f"4. Keep the text substantive, realistic, and complete. Avoid generic fillers or placeholder markers like '[Insert date here]' - write complete, finished sentences based on the provided fields.\n"
            f"5. Do NOT include preambles, introductory comments (like 'Here is your section...'), or code block fences unless code syntax is requested."
        )

        user_content = f"Draft this section now. Additional user formatting/details request: '{custom_instructions}'" if custom_instructions else "Draft this section now based strictly on the guidelines."

        try:
            lower_model = selected_model.lower()
            options = {
                "temperature": 0.7,
                "num_ctx": 4096,
                "num_predict": 1024,
            }
            if any(x in lower_model for x in ["phi4", "phi-4", "deepseek", "coder", "gemma", "glm", "llama", "mistral"]):
                options["temperature"] = 0.2
                options["num_ctx"] = 4096
                options["num_predict"] = 800

            response = await ollama_client.chat(
                model=selected_model,
                messages=[
                    {"role": "system", "content": system_instructions},
                    {"role": "user", "content": user_content}
                ],
                options=options
            )
            return response['message']['content'].strip()
        except Exception as e:
            logger.error(f"Error generating section {section_name}: {e}")
            return f"*(Failed to generate content for this section. Local Ollama encountered an error: {str(e)})*"

    def export_to_docx(self, doc_title: str, metadata: Dict[str, Any], sections: List[Dict[str, Any]], filepath: str):
        """
        Exports the compiled document structure into a polished Word file (.docx).
        Uses python-docx to apply standard styles, bold headings, tables, margins.
        """
        logger.info(f"Exporting to DOCX: {filepath}")
        doc = CreateDocxDocument()
        
        # Set professional 1-inch margins
        for section in doc.sections:
            section.top_margin = Inches(1)
            section.bottom_margin = Inches(1)
            section.left_margin = Inches(1)
            section.right_margin = Inches(1)

        # Style Setup (Font and Colors)
        # We will use Arial for a premium, clean corporate look
        style = doc.styles['Normal']
        font = style.font
        font.name = 'Arial'
        font.size = Pt(11)
        font.color.rgb = RGBColor(0x33, 0x33, 0x33) # Off-black charcoal

        # Document Header / Brand Strip
        header = doc.sections[0].header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        h_run = hp.add_run("CONFIDENTIAL  |  AI AUTOMATED ENTERPRISE DOCS")
        h_run.font.size = Pt(8.5)
        h_run.font.color.rgb = RGBColor(0x99, 0x99, 0x99)

        # Main Document Title
        title_p = doc.add_paragraph()
        title_p.paragraph_format.space_before = Pt(0)
        title_p.paragraph_format.space_after = Pt(24)
        title_run = title_p.add_run(doc_title.upper())
        title_run.font.size = Pt(22)
        title_run.font.bold = True
        title_run.font.color.rgb = RGBColor(0x11, 0x18, 0x27) # Dark Slate Gray

        # Metadata Table
        if metadata:
            meta_table = doc.add_table(rows=0, cols=2)
            meta_table.style = 'Light Shading Accent 1'
            meta_table.autofit = True
            
            for key, val in metadata.items():
                if val:
                    row = meta_table.add_row()
                    cell_label = row.cells[0]
                    cell_val = row.cells[1]
                    
                    cell_label.paragraphs[0].add_run(key.replace('_', ' ').title()).bold = True
                    cell_val.paragraphs[0].add_run(str(val))
            
            # Spacer
            spacer = doc.add_paragraph()
            spacer.paragraph_format.space_after = Pt(18)

        # Write Sections
        for s in sections:
            # Section Heading
            sh_p = doc.add_paragraph()
            sh_p.paragraph_format.space_before = Pt(18)
            sh_p.paragraph_format.space_after = Pt(6)
            sh_p.paragraph_format.keep_with_next = True
            
            sh_run = sh_p.add_run(s["name"])
            sh_run.font.size = Pt(14)
            sh_run.font.bold = True
            sh_run.font.color.rgb = RGBColor(0x1F, 0x29, 0x37) # Muted dark gray
            
            # Section Content
            lines = s.get("content", "").splitlines()
            for line in lines:
                line_stripped = line.strip()
                if not line_stripped:
                    continue
                
                # Check for bullet point
                if line_stripped.startswith("* ") or line_stripped.startswith("- "):
                    p = doc.add_paragraph(style='List Bullet')
                    p.paragraph_format.space_after = Pt(4)
                    p.add_run(line_stripped[2:])
                # Check for sub-heading
                elif line_stripped.startswith("### "):
                    p = doc.add_paragraph()
                    p.paragraph_format.space_before = Pt(8)
                    p.paragraph_format.space_after = Pt(4)
                    p.paragraph_format.keep_with_next = True
                    run = p.add_run(line_stripped[4:])
                    run.bold = True
                    run.font.size = Pt(12)
                elif line_stripped.startswith("## "):
                    p = doc.add_paragraph()
                    p.paragraph_format.space_before = Pt(10)
                    p.paragraph_format.space_after = Pt(4)
                    p.paragraph_format.keep_with_next = True
                    run = p.add_run(line_stripped[3:])
                    run.bold = True
                    run.font.size = Pt(13)
                else:
                    # Normal paragraph
                    p = doc.add_paragraph()
                    p.paragraph_format.space_after = Pt(8)
                    p.add_run(line_stripped)

        # Footer
        footer = doc.sections[0].footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        f_run = fp.add_run("Generated dynamically by CON AI Platform using local models. Page 1")
        f_run.font.size = Pt(8)
        f_run.font.color.rgb = RGBColor(0xBB, 0xBB, 0xBB)

        # Save document
        doc.save(filepath)
        logger.info(f"DOCX successfully saved at {filepath}")

    def export_to_excel(self, doc_title: str, metadata: Dict[str, Any], sections: List[Dict[str, Any]], filepath: str):
        """
        Exports the document to a polished Excel spreadsheet (.xlsx).
        Best suited for spreadsheets, tables, form outlines, financial reports.
        Uses openpyxl with beautiful theme styles (warm, professional navy/slate headers).
        """
        logger.info(f"Exporting to Excel: {filepath}")
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Document Profile"
        
        # Gridlines enabled
        ws.views.sheetView[0].showGridLines = True

        # Styles definition
        font_title = Font(name="Segoe UI", size=16, bold=True, color="1F2937")
        font_section = Font(name="Segoe UI", size=12, bold=True, color="FFFFFF")
        font_bold = Font(name="Segoe UI", size=10, bold=True, color="374151")
        font_normal = Font(name="Segoe UI", size=10, color="4B5563")
        
        fill_header = PatternFill(start_color="1F2937", end_color="1F2937", fill_type="solid") # Dark Gray
        fill_stripe = PatternFill(start_color="F9FAFB", end_color="F9FAFB", fill_type="solid") # Zebra Light Gray
        fill_meta = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid")
        
        align_left = Alignment(horizontal="left", vertical="center", wrap_text=True)
        align_center = Alignment(horizontal="center", vertical="center")
        
        border_thin_side = Side(border_style="thin", color="E5E7EB")
        border_cell = Border(left=border_thin_side, right=border_thin_side, top=border_thin_side, bottom=border_thin_side)

        # 1. Title Block
        ws.merge_cells("A1:D2")
        title_cell = ws["A1"]
        title_cell.value = doc_title.upper()
        title_cell.font = font_title
        title_cell.alignment = Alignment(horizontal="left", vertical="center")
        ws.row_dimensions[1].height = 20
        ws.row_dimensions[2].height = 20
        
        # Spacer
        row_idx = 4
        
        # 2. Metadata Profile Section
        if metadata:
            ws.cell(row=row_idx, column=1, value="METADATA FIELDS").font = font_bold
            ws.cell(row=row_idx, column=2, value="VALUE").font = font_bold
            ws.row_dimensions[row_idx].height = 22
            ws.cell(row=row_idx, column=1).fill = fill_meta
            ws.cell(row=row_idx, column=2).fill = fill_meta
            
            row_idx += 1
            for k, v in metadata.items():
                if v:
                    cell_k = ws.cell(row=row_idx, column=1, value=k.replace('_', ' ').title())
                    cell_v = ws.cell(row=row_idx, column=2, value=str(v))
                    cell_k.font = font_bold
                    cell_v.font = font_normal
                    cell_k.alignment = align_left
                    cell_v.alignment = align_left
                    cell_k.border = border_cell
                    cell_v.border = border_cell
                    ws.row_dimensions[row_idx].height = 20
                    row_idx += 1
            
            # Spacer row
            row_idx += 1

        # 3. Document Sections
        for s in sections:
            # Section Header row
            ws.merge_cells(start_row=row_idx, start_column=1, end_row=row_idx, end_column=4)
            h_cell = ws.cell(row=row_idx, column=1, value=s["name"])
            h_cell.font = font_section
            h_cell.fill = fill_header
            h_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
            ws.row_dimensions[row_idx].height = 26
            row_idx += 1
            
            # Write content lines
            content_lines = s.get("content", "").splitlines()
            for line in content_lines:
                line_stripped = line.strip()
                if not line_stripped:
                    continue
                
                # Check if it looks like a table row (contains | )
                if "|" in line_stripped and line_stripped.count("|") >= 2:
                    # Parse Markdown Table Row
                    parts = [p.strip() for p in line_stripped.split("|")]
                    # Skip separators like |---|---|
                    if all(p == "" or all(c == "-" for c in p) for p in parts):
                        continue
                    
                    # Clean out empty boundary slots if split created them
                    if parts[0] == "":
                        parts = parts[1:]
                    if parts and parts[-1] == "":
                        parts = parts[:-1]
                        
                    ws.row_dimensions[row_idx].height = 22
                    for col_num, val in enumerate(parts, start=1):
                        cell = ws.cell(row=row_idx, column=col_num, value=val)
                        # Bold table headers
                        if "Medication" in parts or "Dosage" in parts or "Header" in parts or "Field" in parts:
                            cell.font = font_bold
                            cell.fill = fill_meta
                        else:
                            cell.font = font_normal
                        cell.border = border_cell
                        cell.alignment = align_left
                    row_idx += 1
                else:
                    # Write regular narrative paragraph
                    ws.merge_cells(start_row=row_idx, start_column=1, end_row=row_idx, end_column=4)
                    cell = ws.cell(row=row_idx, column=1, value=line_stripped)
                    cell.font = font_normal
                    cell.alignment = align_left
                    # Set a higher height for text cells to fit wrapped text
                    num_chars = len(line_stripped)
                    num_lines = max(1, num_chars // 80)
                    ws.row_dimensions[row_idx].height = 16 * num_lines
                    row_idx += 1
            
            # Spacer row between sections
            row_idx += 1

        # Autofit columns nicely
        ws.column_dimensions['A'].width = 25
        ws.column_dimensions['B'].width = 30
        ws.column_dimensions['C'].width = 25
        ws.column_dimensions['D'].width = 35

        # Save spreadsheet
        wb.save(filepath)
        logger.info(f"Excel successfully saved at {filepath}")

    async def enhance_document(
        self,
        title: str,
        industry: str,
        sections: List[Dict[str, Any]],
        selected_model: str
    ) -> Dict[str, Any]:
        """
        Runs a sequential enhancement pass using Ollama over each section.
        Refines structure, inserts responsive table grids and text flow-diagrams.
        """
        logger.info(f"Enhancing document '{title}' using {selected_model}")
        enhanced_sections = []
        
        for s in sections:
            section_name = s.get("name", "")
            content = s.get("content", "")
            
            if not content.strip():
                enhanced_sections.append({"name": section_name, "content": content})
                continue
                
            system_instructions = (
                f"You are a world-class Technical Editor specializing in the {industry} industry.\n"
                f"Refine and enhance formatting for the section: \"{section_name}\"\n"
                f"from the document: \"{title}\".\n\n"
                f"Enforce these rules strictly:\n"
                f"1. Structure any sequential lists of values, tables, specs, or rates as clear Markdown Tables.\n"
                f"2. Add simple flowchart diagrams using text boxes/arrows (e.g. [Component A] -> [Component B]) if describing structures or step-by-step logic.\n"
                f"3. Make text substantive, highly engaging, and technical.\n"
                f"4. Do NOT output section title or introductions. Output ONLY the polished content."
            )
            
            try:
                lower_model = selected_model.lower()
                options = {
                    "temperature": 0.2,
                    "num_ctx": 4096,
                    "num_predict": 1200,
                }
                
                response = await ollama_client.chat(
                    model=selected_model,
                    messages=[
                        {"role": "system", "content": system_instructions},
                        {"role": "user", "content": f"Polish the following content now:\n\n{content}"}
                    ],
                    options=options
                )
                
                enhanced_content = response['message']['content'].strip()
                enhanced_sections.append({"name": section_name, "content": enhanced_content})
            except Exception as e:
                logger.error(f"Failed to enhance section '{section_name}': {e}")
                enhanced_sections.append({"name": section_name, "content": content})
                
        return {"sections": enhanced_sections}

    def export_to_pdf(self, doc_title: str, metadata: Dict[str, Any], sections: List[Dict[str, Any]], filepath: str):
        """
        Exports the compiled document structure into a polished PDF file using fpdf2.
        """
        logger.info(f"Exporting to PDF: {filepath}")
        from fpdf import FPDF
        
        class CustomPDF(FPDF):
            def __init__(self, doc_title_header):
                super().__init__()
                self.doc_title_header = doc_title_header

            def header(self):
                self.set_font('helvetica', 'B', 8)
                self.set_text_color(150, 150, 150)
                self.cell(0, 10, f'{self.doc_title_header.upper()}  |  CONFIDENTIAL', align='R')
                self.ln(10)

            def footer(self):
                self.set_y(-15)
                self.set_font('helvetica', 'I', 8)
                self.set_text_color(180, 180, 180)
                self.cell(0, 10, f'Generated dynamically by CON AI Platform. Page {self.page_no()}', align='C')

        pdf = CustomPDF(doc_title)
        pdf.add_page()
        pdf.set_auto_page_break(auto=True, margin=15)
        
        # Title Block
        pdf.set_font('helvetica', 'B', 20)
        pdf.set_text_color(17, 24, 39)
        pdf.multi_cell(0, 15, doc_title.upper())
        pdf.ln(5)

        # Metadata Table
        if metadata:
            pdf.set_font('helvetica', 'B', 10)
            pdf.set_text_color(80, 80, 80)
            pdf.set_fill_color(245, 245, 245)
            
            for key, val in metadata.items():
                if val:
                    label = key.replace('_', ' ').title()
                    pdf.cell(50, 8, label, border=1, fill=True)
                    pdf.set_font('helvetica', '', 10)
                    pdf.cell(0, 8, str(val), border=1, ln=True)
                    pdf.set_font('helvetica', 'B', 10)
            pdf.ln(10)

        # Content Sections
        for s in sections:
            pdf.set_font('helvetica', 'B', 13)
            pdf.set_text_color(31, 41, 55)
            pdf.multi_cell(0, 10, s["name"])
            pdf.ln(3)

            pdf.set_font('helvetica', '', 10)
            pdf.set_text_color(51, 51, 51)
            
            lines = s.get("content", "").splitlines()
            for line in lines:
                line_stripped = line.strip()
                if not line_stripped:
                    continue
                
                # Ensure we always start at left margin
                pdf.x = pdf.l_margin

                # Check for flowchart / text diagrams containing components linked by arrows
                if "->" in line_stripped or "=>" in line_stripped:
                    pdf.set_font('courier', '', 8.5)
                    pdf.set_text_color(75, 85, 99)
                    pdf.multi_cell(0, 5, f"   {line_stripped}", border=0)
                    pdf.set_font('helvetica', '', 10)
                    pdf.set_text_color(51, 51, 51)
                    pdf.ln(1.5)
                
                # Simple table rows
                elif "|" in line_stripped and line_stripped.count("|") >= 2:
                    parts = [p.strip() for p in line_stripped.split("|")]
                    if all(p == "" or all(c == "-" for c in p) for p in parts):
                        continue
                    if parts[0] == "":
                        parts = parts[1:]
                    if parts and parts[-1] == "":
                        parts = parts[:-1]
                    
                    # Compute header row
                    is_header = any(header_word in parts for header_word in ["Medication", "Dosage", "Header", "Field", "Role", "Component", "Step"]) or lines.index(line) == 0
                    pdf.set_font('helvetica', 'B' if is_header else '', 8.5)
                    pdf.set_text_color(17, 24, 39)
                    
                    col_width = 190 / max(1, len(parts))
                    # Render cells in row
                    for part in parts:
                        pdf.cell(col_width, 7, part[:32], border=1) # Limit string length to 32 chars to prevent cell text overlaps
                    pdf.ln(7.5)
                    
                    # Reset default styles
                    pdf.set_font('helvetica', '', 10)
                    pdf.set_text_color(51, 51, 51)
                
                # Blockquotes
                elif line_stripped.startswith("> "):
                    pdf.set_font('helvetica', 'I', 9.5)
                    pdf.set_text_color(109, 91, 142) # Accent purple style
                    pdf.multi_cell(0, 6, f"   {line_stripped[2:]}")
                    pdf.set_font('helvetica', '', 10)
                    pdf.set_text_color(51, 51, 51)
                    pdf.ln(1.5)

                # Headers
                elif line_stripped.startswith("### "):
                    pdf.ln(1.5)
                    pdf.set_font('helvetica', 'B', 11)
                    pdf.multi_cell(0, 8, line_stripped[4:])
                    pdf.set_font('helvetica', '', 10)
                    pdf.ln(1.5)
                elif line_stripped.startswith("## "):
                    pdf.ln(2)
                    pdf.set_font('helvetica', 'B', 12)
                    pdf.multi_cell(0, 8, line_stripped[3:])
                    pdf.set_font('helvetica', '', 10)
                    pdf.ln(2)
                
                # Bullet points (using pre-bullet indent character logic safely)
                elif line_stripped.startswith("* ") or line_stripped.startswith("- "):
                    pdf.multi_cell(0, 6, f"  -  {line_stripped[2:]}")
                    pdf.ln(1.5)
                else:
                    pdf.multi_cell(0, 6, line_stripped)
                    pdf.ln(2)
            
            pdf.ln(5)

        pdf.output(filepath)
        logger.info(f"PDF successfully saved at {filepath}")

docgen_service = DocGenService()


