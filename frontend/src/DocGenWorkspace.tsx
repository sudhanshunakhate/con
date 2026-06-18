import React, { useState, useEffect } from 'react';
import { 
  Sparkles, FileText, Shield, Code2, User, Landmark, Briefcase, Plus, 
  Loader2, ArrowRight, ArrowLeft, Printer, Download, Eye, FileSpreadsheet, 
  Edit3, Check, RefreshCw, X, HelpCircle, Upload
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getModelDisplayDetails } from './App';

interface DocGenWorkspaceProps {
  user: any;
  availableModels: string[];
}

export default function DocGenWorkspace({ user, availableModels }: DocGenWorkspaceProps) {
  // ── Step State ──
  const [currentStep, setCurrentStep] = useState<number>(1);
  
  // Step 1: Domain Selection ('development' | 'administration')
  const [domain, setDomain] = useState<string>('');

  // Step 2: Project Selection
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [loadingProjects, setLoadingProjects] = useState<boolean>(false);

  // Step 3: Document Setup & Configuration
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [selectedModel, setSelectedModel] = useState<string>(availableModels[0] || 'llama3:latest');
  const [customPrompt, setCustomPrompt] = useState<string>('');
  
  // Custom template state
  const [currentFields, setCurrentFields] = useState<any[]>([]);
  const [newFieldName, setNewFieldName] = useState<string>('');
  const [customFieldKeys, setCustomFieldKeys] = useState<string[]>([]);
  const [showSaveModal, setShowSaveModal] = useState<boolean>(false);
  const [saveTplName, setSaveTplName] = useState<string>('');
  const [saveTplDesc, setSaveTplDesc] = useState<string>('');
  const [saveTplIndustry, setSaveTplIndustry] = useState<string>('');
  const [saveTplIcon, setSaveTplIcon] = useState<string>('Briefcase');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>('');
  const [isSavingTpl, setIsSavingTpl] = useState<boolean>(false);

  // Custom section titles added by user
  const [customSectionTitles, setCustomSectionTitles] = useState<string[]>([]);
  const [newSectionTitle, setNewSectionTitle] = useState<string>('');

  // Context docs (File upload list)
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [docSessionId] = useState<string>(() => `docgen_${Math.random().toString(36).substring(2, 15)}`);

  // Loading & Generation States
  const [isPlanning, setIsPlanning] = useState<boolean>(false);
  const [isGeneratingAll, setIsGeneratingAll] = useState<boolean>(false);
  const [activeGeneratingSection, setActiveGeneratingSection] = useState<string | null>(null);
  const [exportLoading, setExportLoading] = useState<string | null>(null); // 'docx' | 'pdf'

  // Dynamic Document Contents
  const [fieldsData, setFieldsData] = useState<Record<string, string>>({});
  const [customInstructions, setCustomInstructions] = useState<string>('');
  const [documentSections, setDocumentSections] = useState<any[]>([]);
  const [documentTitle, setDocumentTitle] = useState<string>('');
  const [documentIndustry, setDocumentIndustry] = useState<string>('');
  const [documentDescription, setDocumentDescription] = useState<string>('');

  // Step 4 & 5: Modals, finalization and Enhancements
  const [showEditWarning, setShowEditWarning] = useState<boolean>(false);
  const [isEnhancing, setIsEnhancing] = useState<boolean>(false);
  const [enhancedDocument, setEnhancedDocument] = useState<boolean>(false);
  const [unenhancedSections, setUnenhancedSections] = useState<any[]>([]);

  // Load templates and projects on mount
  useEffect(() => {
    fetchTemplates(undefined, true);
    if (user?.user_id) {
      fetchProjects();
    }
  }, [user]);

  // Update selected model when available models populate
  useEffect(() => {
    if (availableModels.length > 0 && !availableModels.includes(selectedModel)) {
      setSelectedModel(availableModels[0]);
    }
  }, [availableModels]);

  const fetchTemplates = async (selectId?: string, forceSelectFirst: boolean = false) => {
    try {
      const res = await fetch('/api/docgen/templates');
      if (!res.ok) throw new Error('API response not OK');
      const data = await res.json();
      if (Array.isArray(data)) {
        setTemplates(data);
        if (selectId) {
          const matched = data.find(t => t.id === selectId);
          if (matched) {
            handleSelectTemplate(matched);
            return;
          }
        }
        if (forceSelectFirst && data.length > 0) {
          handleSelectTemplate(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load templates', err);
    }
  };

  const fetchProjects = async () => {
    setLoadingProjects(true);
    try {
      const res = await fetch('/api/projects', {
        headers: { 'x-user-id': user.user_id }
      });
      if (res.ok) {
        const data = await res.json();
        setProjects(data || []);
      }
    } catch (err) {
      console.error('Failed to load projects', err);
    } finally {
      setLoadingProjects(false);
    }
  };

  const interpolateText = (text: string, data: Record<string, string>) => {
    if (!text) return '';
    let result = text;
    Object.entries(data).forEach(([key, val]) => {
      const placeholder = `{${key}}`;
      result = result.replaceAll(placeholder, val || `[${formatLabel(key)}]`);
    });
    return result;
  };

  const handleAddCustomField = () => {
    if (!newFieldName.trim()) return;
    const cleanKey = newFieldName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
    
    // Check if key already exists
    if (currentFields.some(f => f.key === cleanKey)) {
      alert('Field variable already exists!');
      return;
    }

    const newField = {
      key: cleanKey,
      label: newFieldName.trim(),
      type: 'text',
      placeholder: `Enter ${newFieldName.trim()}`
    };

    setCurrentFields(prev => [...prev, newField]);
    setFieldsData(prev => ({ ...prev, [cleanKey]: '' }));
    setCustomFieldKeys(prev => [...prev, cleanKey]);
    setNewFieldName('');
  };

  const handleRemoveCustomField = (key: string) => {
    setCurrentFields(prev => prev.filter(f => f.key !== key));
    setFieldsData(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setCustomFieldKeys(prev => prev.filter(k => k !== key));
  };

  const handleSaveTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveTplName.trim()) return;
    setIsSavingTpl(true);
    setSaveSuccessMsg('');

    const payload = {
      name: saveTplName.trim(),
      industry: saveTplIndustry || documentIndustry || 'IT',
      description: saveTplDesc.trim() || documentDescription || 'Saved custom document blueprint.',
      icon: saveTplIcon,
      fields: currentFields,
      sections: documentSections.map(s => ({
        name: s.name,
        description: s.description || 'Custom blueprint section.',
        guidelines: s.guidelines || 'Draft content based on provided details.'
      }))
    };

    try {
      const res = await fetch('/api/docgen/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Save template failed');
      const data = await res.json();
      
      setSaveSuccessMsg('Template saved successfully!');
      setTimeout(() => {
        setShowSaveModal(false);
        setSaveSuccessMsg('');
      }, 1500);
      
      // Refresh templates list and select newly saved template
      await fetchTemplates(data.id);
      
    } catch (err) {
      console.error(err);
      alert('Failed to save template. Check backend log details.');
    } finally {
      setIsSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm('Are you sure you want to delete this custom template?')) return;
    try {
      const res = await fetch(`/api/docgen/templates/${templateId}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Delete failed');
      
      alert('Template deleted successfully!');
      await fetchTemplates();
      // If deleted template was currently selected, select another one
      if (selectedTemplate?.id === templateId) {
        setSelectedTemplate(null);
      }
    } catch (err) {
      console.error(err);
      alert('Failed to delete custom template.');
    }
  };

  const handleSelectTemplate = (template: any) => {
    setSelectedTemplate(template);
    setDocumentTitle(template.name);
    setDocumentIndustry(template.industry);
    setDocumentDescription(template.description);
    setCustomPrompt('');
    setCustomSectionTitles([]);
    setCustomFieldKeys([]);
    
    // Set custom template fields
    const fields = template.fields || [];
    setCurrentFields(fields);
    
    // Initialize required fields
    const initialFields: Record<string, string> = {};
    fields.forEach((f: any) => {
      if (f.type === 'date') {
        initialFields[f.key] = new Date().toISOString().split('T')[0];
      } else {
        initialFields[f.key] = '';
      }
    });
    setFieldsData(initialFields);
    setCustomInstructions('');

    // Set planned sections outline
    const planned = template.sections.map((s: any) => ({
      name: s.name,
      description: s.description,
      guidelines: s.guidelines,
      content: '',
      status: 'empty',
      isEditing: false
    }));
    setDocumentSections(planned);
  };

  // Plan custom template via LLM based on user prompt
  const planCustomTemplate = async () => {
    if (!customPrompt.trim()) return;
    setIsPlanning(true);
    setSelectedTemplate(null);
    setCustomSectionTitles([]);
    setCustomFieldKeys([]);
    
    try {
      const res = await fetch('/api/docgen/detect-and-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: customPrompt,
          model: selectedModel
        })
      });
      
      if (!res.ok) throw new Error('Planning failed');
      const plan = await res.json();
      
      setDocumentTitle(plan.title || 'Dynamic Document');
      setDocumentIndustry(plan.industry || 'General');
      setDocumentDescription(plan.description || 'Custom generated document plan.');
      
      const fields = plan.fields || [];
      setCurrentFields(fields);
      
      const initialFields: Record<string, string> = {};
      fields.forEach((f: any) => {
        if (f.type === 'date') {
          initialFields[f.key] = new Date().toISOString().split('T')[0];
        } else {
          initialFields[f.key] = '';
        }
      });
      setFieldsData(initialFields);
      
      const sections = plan.sections || [];
      const planned = sections.map((s: any) => ({
        name: s.name,
        description: s.description,
        guidelines: s.guidelines,
        content: '',
        status: 'empty',
        isEditing: false
      }));
      setDocumentSections(planned);
      
    } catch (err) {
      console.error('Custom planning error', err);
      alert('Failed to plan custom template. Make sure your local server is running.');
    } finally {
      setIsPlanning(false);
    }
  };

  const planStructureFromDescription = async () => {
    if (!documentDescription.trim()) return;
    setIsPlanning(true);
    setSelectedTemplate(null);
    setCustomSectionTitles([]);
    setCustomFieldKeys([]);
    
    try {
      const res = await fetch('/api/docgen/detect-and-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: documentDescription,
          model: selectedModel
        })
      });
      
      if (!res.ok) throw new Error('Planning failed');
      const plan = await res.json();
      
      // Update states dynamically
      setDocumentTitle(plan.title || documentTitle || 'Dynamic Document');
      setDocumentIndustry(plan.industry || documentIndustry || 'General');
      
      const fields = plan.fields || [];
      setCurrentFields(fields);
      
      const initialFields: Record<string, string> = {};
      fields.forEach((f: any) => {
        if (f.type === 'date') {
          initialFields[f.key] = new Date().toISOString().split('T')[0];
        } else {
          initialFields[f.key] = '';
        }
      });
      setFieldsData(initialFields);
      
      const sections = plan.sections || [];
      const planned = sections.map((s: any) => ({
        name: s.name,
        description: s.description,
        guidelines: s.guidelines,
        content: '',
        status: 'empty',
        isEditing: false
      }));
      setDocumentSections(planned);
      
    } catch (err) {
      console.error('Custom planning error', err);
      alert('Failed to plan layout from description.');
    } finally {
      setIsPlanning(false);
    }
  };

  // Add custom section title to the blueprint
  const handleAddCustomSection = () => {
    if (!newSectionTitle.trim()) return;
    const title = `${documentSections.length + 1}. ${newSectionTitle}`;
    
    // Add to active sections list
    setDocumentSections(prev => [
      ...prev,
      {
        name: title,
        description: 'User created custom section.',
        guidelines: 'Draft custom section contents dynamically.',
        content: '',
        status: 'empty',
        isEditing: false
      }
    ]);
    
    setCustomSectionTitles(prev => [...prev, newSectionTitle]);
    setNewSectionTitle('');
  };

  const handleRemoveCustomSection = (index: number) => {
    setDocumentSections(prev => prev.filter((_, idx) => idx !== index));
  };

  // Generate content for single section
  const generateSectionContent = async (index: number) => {
    const section = documentSections[index];
    if (!section) return;
    
    updateSectionState(index, { status: 'generating', content: '' });
    setActiveGeneratingSection(section.name);
    
    try {
      const res = await fetch('/api/docgen/generate-section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document_title: interpolateText(documentTitle, fieldsData),
          industry: documentIndustry,
          section_name: interpolateText(section.name, fieldsData),
          section_description: interpolateText(section.description, fieldsData),
          section_guidelines: interpolateText(section.guidelines, fieldsData),
          global_fields: fieldsData,
          custom_instructions: customInstructions,
          selected_model: selectedModel,
          project_id: selectedProjectId || null,
          conversation_id: docSessionId
        })
      });
      
      if (!res.ok) throw new Error('Generation failed');
      const result = await res.json();
      
      updateSectionState(index, { 
        status: 'ready', 
        content: result.content 
      });
      
      return result.content;
    } catch (err) {
      console.error('Error generating section', err);
      updateSectionState(index, { 
        status: 'empty', 
        content: `*(Generation failed. Error: ${err instanceof Error ? err.message : 'Unknown error'})*` 
      });
      return null;
    } finally {
      setActiveGeneratingSection(null);
    }
  };

  // Sequential full document generation
  const generateFullDocument = async () => {
    if (isGeneratingAll) return;
    setIsGeneratingAll(true);
    
    try {
      for (let i = 0; i < documentSections.length; i++) {
        await generateSectionContent(i);
      }
      // Advance to review step
      setCurrentStep(4);
    } catch (err) {
      console.error('Full generation failed', err);
    } finally {
      setIsGeneratingAll(false);
    }
  };

  const updateSectionState = (index: number, updates: any) => {
    setDocumentSections(prev => prev.map((s, idx) => idx === index ? { ...s, ...updates } : s));
  };

  const handleContentEdit = (index: number, newContent: string) => {
    updateSectionState(index, { content: newContent });
  };

  // Upload local helper docs to augment context
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !user) return;
    const files = Array.from(e.target.files);
    setIsUploading(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`/api/files/upload/${docSessionId}`, {
          method: 'POST',
          headers: { 'x-user-id': user.user_id },
          body: formData
        });
        if (res.ok) {
          setStagedFiles(prev => [...prev, file]);
        } else {
          alert(`Failed to upload reference file: ${file.name}`);
        }
      }
    } catch (err) {
      console.error('File upload failed', err);
      alert('Failed to upload reference files.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveFile = (index: number) => {
    setStagedFiles(prev => prev.filter((_, idx) => idx !== index));
  };

  // Warnings modal for editing (Step 4 -> Step 3)
  const handleConfirmEdit = () => {
    setShowEditWarning(false);
    // Go back to step 3 configuration studio
    setCurrentStep(3);
  };

  // Enhance Document (Step 5 Finalization pass)
  const handleFinalizeAndEnhance = async (shouldEnhance: boolean) => {
    // Archive original unenhanced sections so user can revert back
    setUnenhancedSections([...documentSections]);
    
    // Progress flow
    setCurrentStep(5);
    
    if (!shouldEnhance) {
      setEnhancedDocument(false);
      return;
    }

    setIsEnhancing(true);
    try {
      const res = await fetch('/api/docgen/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: documentTitle,
          industry: documentIndustry,
          sections: documentSections.map(s => ({ name: s.name, content: s.content })),
          selected_model: selectedModel
        })
      });
      
      if (!res.ok) throw new Error('Enhancement failed');
      const data = await res.json();
      
      // Merge enhanced content back to sections
      if (Array.isArray(data.sections)) {
        const merged = documentSections.map((s, idx) => {
          const matchingEnhanced = data.sections.find((es: any) => es.name === s.name);
          return {
            ...s,
            content: matchingEnhanced ? matchingEnhanced.content : s.content
          };
        });
        setDocumentSections(merged);
      }
      setEnhancedDocument(true);
    } catch (err) {
      console.error('Failed to enhance document', err);
      // Still show step 5, let them export original
      setEnhancedDocument(false);
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleRevertToOriginal = () => {
    if (unenhancedSections.length > 0) {
      setDocumentSections([...unenhancedSections]);
      setEnhancedDocument(false);
    }
  };

  // Exports: PDF, Word, and Excel
  const exportDocument = async (format: 'docx' | 'pdf' | 'xlsx') => {
    setExportLoading(format);
    try {
      const res = await fetch('/api/docgen/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: interpolateText(documentTitle, fieldsData),
          metadata: fieldsData,
          sections: documentSections.map(s => ({ 
            name: interpolateText(s.name, fieldsData), 
            content: s.content 
          })),
          format: format
        })
      });
      
      if (!res.ok) throw new Error('Export failed');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${documentTitle.toLowerCase().replace(/ /g, '_')}.${format === 'pdf' ? 'pdf' : format === 'xlsx' ? 'xlsx' : 'docx'}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export error', err);
      alert(`Export to ${format.toUpperCase()} failed. Check if server requirements are installed.`);
    } finally {
      setExportLoading(null);
    }
  };

  const triggerNativePrint = () => {
    window.print();
  };

  const getTemplateIcon = (iconName: string) => {
    switch (iconName) {
      case 'FileText': return <FileText size={18} />;
      case 'Shield': return <Shield size={18} />;
      case 'Code2': return <Code2 size={18} />;
      case 'User': return <User size={18} />;
      case 'Landmark': return <Landmark size={18} />;
      default: return <Briefcase size={18} />;
    }
  };

  const formatLabel = (str: string) => {
    return str.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const preprocessMarkdown = (content: string): string => {
    if (!content) return '';
    return content
      .replace(/\$\\rightarrow\$/g, ' → ')
      .replace(/\\rightarrow/g, ' → ')
      .replace(/\$\\Rightarrow\$/g, ' ⇒ ')
      .replace(/\\Rightarrow/g, ' ⇒ ')
      .replace(/\$\\leftarrow\$/g, ' ← ')
      .replace(/\\leftarrow/g, ' ← ')
      .replace(/\$\\Leftarrow\$/g, ' ⇐ ')
      .replace(/\\Leftarrow/g, ' ⇐ ')
      .replace(/\$\\leftrightarrow\$/g, ' ↔ ')
      .replace(/\\leftrightarrow/g, ' ↔ ')
      .replace(/\$\\implies\$/g, ' ⟹ ')
      .replace(/\\implies/g, ' ⟹ ')
      .replace(/\$\\iff\$/g, ' ⟺ ')
      .replace(/\\iff/g, ' ⟺ ');
  };

  const completedSections = documentSections.filter(s => s.status === 'ready').length;
  const totalSections = documentSections.length;
  const progressPercent = totalSections > 0 ? Math.round((completedSections / totalSections) * 100) : 0;

  // Determine if Step 2 (Select Project) should be hidden/skipped
  const skipProjectStep = domain === 'administration' || projects.length === 0;

  // Construct steps list dynamically
  const stepItems = [
    { step: 1, label: 'Select Domain' },
    ...(!skipProjectStep ? [{ step: 2, label: 'Select Project' }] : []),
    { step: 3, label: 'Setup Studio' },
    { step: 4, label: 'Review & Finalize' },
    { step: 5, label: 'Export Package' },
  ];

  return (
    <div className="docgen-view">
      <header className="docgen-header">
        <div>
          <h1><Sparkles size={20} className="text-main" /> AI Document Studio</h1>
          <p>Guided step-by-step technical & corporate document engine.</p>
        </div>
      </header>

      {/* ── STEP INDICATOR BAR ── */}
      <div className="ds-step-bar">
        {stepItems.map((item, idx) => (
          <React.Fragment key={item.step}>
            {idx > 0 && <div className="ds-step-connector" />}
            <div className={`ds-step-item ${currentStep === item.step ? 'active' : ''} ${currentStep > item.step ? 'done' : ''}`}>
              <div className="ds-step-num">
                {currentStep > item.step ? '✓' : (idx + 1).toString()}
              </div>
              <span className="ds-step-label">{item.label}</span>
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* ── WIZARD WORKSPACE ── */}
      <main className="ds-body">
        <div className="ds-body-inner">
          
          {/* STEP 1: SELECT DOMAIN */}
          {currentStep === 1 && (
            <div>
              <h2 className="ds-step-title">Select Document Domain</h2>
              <p className="ds-step-subtitle">Identify target audience and framework context for technical or administrative generation.</p>
              
              <div className="ds-domain-grid">
                <div 
                  className={`ds-domain-card ${domain === 'development' ? 'selected' : ''}`}
                  onClick={() => setDomain('development')}
                >
                  <div className="ds-domain-icon">
                    <Code2 size={28} />
                  </div>
                  <h3>Technical Development</h3>
                  <p>Create clean architecture plans, robust API documentations, deep system reports, READMEs, and technical blueprints.</p>
                  <div className="ds-domain-tags">
                    <span className="ds-domain-tag">API Docs</span>
                    <span className="ds-domain-tag">Architecture</span>
                    <span className="ds-domain-tag">Testing</span>
                  </div>
                </div>

                <div 
                  className={`ds-domain-card ${domain === 'administration' ? 'selected' : ''}`}
                  onClick={() => setDomain('administration')}
                >
                  <div className="ds-domain-icon">
                    <Landmark size={28} />
                  </div>
                  <h3>Corporate Administration</h3>
                  <p>Design policies, executive employment offers, corporate charters, SOP guidelines, and mutual non-disclosure agreements.</p>
                  <div className="ds-domain-tags">
                    <span className="ds-domain-tag">Legal</span>
                    <span className="ds-domain-tag">HR Templates</span>
                    <span className="ds-domain-tag">Business Plans</span>
                  </div>
                </div>
              </div>

              <div className="ds-nav-row" style={{ justifyContent: 'flex-end' }}>
                <button 
                  className="ds-nav-btn primary"
                  disabled={!domain}
                  onClick={() => {
                    if (domain === 'administration' || projects.length === 0) {
                      setCurrentStep(3);
                    } else {
                      setCurrentStep(2);
                    }
                  }}
                >
                  <span>Continue</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: SELECT PROJECT */}
          {currentStep === 2 && (
            <div>
              <h2 className="ds-step-title">Bind Project Context</h2>
              <p className="ds-step-subtitle">
                {domain === 'development' 
                  ? 'Mandatory: select the active user-owned or shared project codebase files to ground technical generation.'
                  : 'Optional: bind project references for administrative files, or skip to document setup directly.'}
              </p>

              {loadingProjects ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <Loader2 size={24} className="animate-spin text-main" />
                  <p style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>Fetching user projects...</p>
                </div>
              ) : projects.length === 0 ? (
                <div className="ds-no-projects">
                  <p>No projects found in active workspace.</p>
                  {domain === 'development' && (
                    <p style={{ fontSize: '0.8rem', marginTop: '0.5rem', color: 'red' }}>
                      Warning: You must have a project uploaded to draft development documentation.
                    </p>
                  )}
                </div>
              ) : (
                <div className="ds-project-grid">
                  {projects.map(proj => (
                    <div 
                      key={proj.id}
                      className={`ds-project-card ${selectedProjectId === proj.id ? 'selected' : ''}`}
                      onClick={() => setSelectedProjectId(proj.id)}
                    >
                      <h4>{proj.name}</h4>
                      <p className="ds-proj-meta">{proj.files?.length || 0} Files indexed for context</p>
                      <p className="ds-proj-meta" style={{ fontSize: '0.7rem', marginTop: '0.3rem' }}>
                        Created: {new Date(proj.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="ds-nav-row">
                <button className="ds-nav-btn" onClick={() => setCurrentStep(1)}>
                  <ArrowLeft size={16} />
                  <span>Back</span>
                </button>

                <button 
                  className="ds-nav-btn primary"
                  disabled={domain === 'development' && !selectedProjectId}
                  onClick={() => setCurrentStep(3)}
                >
                  <span>{domain === 'administration' && !selectedProjectId ? 'Skip & Continue' : 'Continue'}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: DOCUMENT SETUP & CONFIGURATION STUDIO */}
          {currentStep === 3 && (
            <div>
              <h2 className="ds-step-title">Document Setup Studio</h2>
              <p className="ds-step-subtitle">Configure blueprint, upload reference material, edit templates, and compile drafts.</p>

              <div className="ds-config-layout">
                {/* Left Side: Setup Panel */}
                <div className="ds-config-left">
                  {/* Select Model */}
                  <div className="ds-panel">
                    <div className="ds-panel-title">1. Generation Intelligence</div>
                    <div className="ds-form-group">
                      <select 
                        value={selectedModel} 
                        onChange={(e) => setSelectedModel(e.target.value)}
                        style={{ width: '100%', cursor: 'pointer' }}
                      >
                        {Array.isArray(availableModels) && availableModels.map(model => (
                          <option key={model} value={model}>{getModelDisplayDetails(model).name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Standard Templates Selector */}
                  <div className="ds-panel">
                    <div className="ds-panel-title">2. Choose Industry Blueprint</div>
                    <div className="ds-tpl-grid">
                      {templates
                        .filter(t => {
                          if (domain === 'development') {
                            return t.industry === 'IT';
                          } else {
                            return t.industry !== 'IT';
                          }
                        })
                        .map(t => (
                          <button
                            key={t.id}
                            className={`ds-tpl-card ${selectedTemplate?.id === t.id ? 'active' : ''}`}
                            onClick={() => handleSelectTemplate(t)}
                            style={{ position: 'relative', paddingRight: t.id.startsWith('custom_') ? '1.8rem' : '0.6rem' }}
                          >
                            {getTemplateIcon(t.icon)}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
                            {t.id.startsWith('custom_') && (
                              <span
                                className="ds-delete-tpl-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTemplate(t.id);
                                }}
                                title="Delete Custom Template"
                              >
                                <X size={12} />
                              </span>
                            )}
                          </button>
                        ))
                      }
                    </div>
                  </div>

                  {/* Custom blueprint text box */}
                  <div className="ds-panel">
                    <div className="ds-panel-title">Or Describe Custom Document</div>
                    <div className="ds-prompt-area">
                      <textarea
                        placeholder="e.g. Service Level Agreement for high-availability SaaS cloud database..."
                        value={customPrompt}
                        onChange={(e) => setCustomPrompt(e.target.value)}
                      />
                      <button 
                        className="ds-generate-btn" 
                        onClick={planCustomTemplate}
                        disabled={isPlanning || !customPrompt.trim()}
                        style={{ padding: '0.5rem', marginTop: '0.4rem', fontSize: '0.8rem' }}
                      >
                        {isPlanning ? 'Planning Blueprint...' : 'Plan Blueprint'}
                      </button>
                    </div>
                  </div>

                  {/* Custom Extra Sections Title Block */}
                  <div className="ds-panel">
                    <div className="ds-panel-title">3. Custom Section Titles</div>
                    <div className="ds-sections-list">
                      {documentSections.slice(selectedTemplate ? selectedTemplate.sections.length : 0).map((s, idx) => (
                        <div key={idx} className="ds-section-chip">
                          <span>{s.name}</span>
                          <button onClick={() => handleRemoveCustomSection(idx + (selectedTemplate ? selectedTemplate.sections.length : 0))}>
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="ds-add-section">
                      <input 
                        type="text" 
                        placeholder="Add section heading..." 
                        value={newSectionTitle}
                        onChange={(e) => setNewSectionTitle(e.target.value)}
                      />
                      <button onClick={handleAddCustomSection}>Add</button>
                    </div>
                  </div>
                </div>

                {/* Right Side: Setup form / contextual details */}
                <div className="ds-config-right">
                  <div className="ds-panel">
                    <div className="ds-panel-title">Document Information</div>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '0.8rem' }}>
                      <div className="ds-form-group">
                        <label>Title</label>
                        <input 
                          type="text" 
                          value={documentTitle} 
                          onChange={(e) => setDocumentTitle(e.target.value)} 
                        />
                      </div>
                      <div className="ds-form-group">
                        <label>Industry</label>
                        <input 
                          type="text" 
                          value={documentIndustry} 
                          onChange={(e) => setDocumentIndustry(e.target.value)} 
                        />
                      </div>
                    </div>
                    <div className="ds-form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.15rem' }}>
                        <label style={{ margin: 0 }}>Objective Description</label>
                        {documentDescription.trim().length > 5 && (
                          <button 
                            type="button"
                            onClick={planStructureFromDescription}
                            disabled={isPlanning}
                            style={{ background: 'none', border: 'none', color: 'var(--accent-purple)', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700, padding: 0, display: 'flex', alignItems: 'center', gap: '4px' }}
                            title="Generate document structure, variables, and sections based on this description"
                          >
                            {isPlanning ? <Loader2 size={10} className="animate-spin" /> : <Sparkles size={10} />}
                            <span>AI Re-plan from description</span>
                          </button>
                        )}
                      </div>
                      <input 
                        type="text" 
                        value={documentDescription} 
                        onChange={(e) => setDocumentDescription(e.target.value)} 
                        placeholder="e.g., Design specifications for API gateway proxy..."
                      />
                    </div>
                  </div>

                  {/* Metadata fields */}
                  {documentSections.length > 0 && (
                    <div className="ds-panel">
                      <div className="ds-panel-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Blueprint Bindings</span>
                        <span style={{ fontSize: '0.7rem', textTransform: 'none', color: 'var(--text-muted)' }}>
                          Use variables like <code>{"{project_name}"}</code>
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                        {currentFields.map((f: any) => (
                          <div key={f.key} className="ds-form-group">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.15rem' }}>
                              <label>{f.label}</label>
                              {customFieldKeys.includes(f.key) && (
                                <button 
                                  type="button"
                                  className="ds-remove-field-btn"
                                  onClick={() => handleRemoveCustomField(f.key)}
                                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0 2px', display: 'flex', alignItems: 'center' }}
                                  title="Remove Variable"
                                >
                                  <X size={10} />
                                </button>
                              )}
                            </div>
                            {f.type === 'select' ? (
                              <select
                                value={fieldsData[f.key] || ''}
                                onChange={(e) => setFieldsData(prev => ({ ...prev, [f.key]: e.target.value }))}
                              >
                                <option value="">Select option</option>
                                {f.options?.map((opt: string) => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={f.type}
                                placeholder={f.placeholder}
                                value={fieldsData[f.key] || ''}
                                onChange={(e) => setFieldsData(prev => ({ ...prev, [f.key]: e.target.value }))}
                              />
                            )}
                          </div>
                        ))}

                        {/* Inline field adder to customize the template bindings */}
                        <div className="ds-add-field" style={{ gridColumn: 'span 2', marginTop: '0.8rem', borderTop: '1px dashed var(--border-subtle)', paddingTop: '0.8rem' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <input 
                              type="text" 
                              placeholder="Add dynamic variable (e.g. Customer Name)..." 
                              value={newFieldName}
                              onChange={(e) => setNewFieldName(e.target.value)}
                              style={{ flex: 1, border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.4rem 0.6rem', fontSize: '0.8rem', background: 'var(--bg-surface)', color: 'var(--text-main)', outline: 'none' }}
                            />
                            <button 
                              type="button"
                              onClick={handleAddCustomField}
                              style={{ background: 'var(--accent-purple)', color: '#fff', border: 'none', borderRadius: '6px', padding: '0.4rem 0.8rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}
                            >
                              Add Field
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Auxiliary Context Files */}
                  <div className="ds-panel">
                    <div className="ds-panel-title">Reference Text Docs</div>
                    <label className="ds-upload-zone" style={{ pointerEvents: isUploading ? 'none' : 'auto', opacity: isUploading ? 0.7 : 1 }}>
                      <input 
                        type="file" 
                        multiple 
                        accept=".txt,.md,.docx,.pdf"
                        style={{ display: 'none' }} 
                        onChange={handleFileUpload}
                        disabled={isUploading}
                      />
                      {isUploading ? (
                        <>
                          <Loader2 size={24} className="animate-spin text-main" style={{ marginBottom: '0.2rem' }} />
                          <span style={{ fontWeight: 500 }}>Uploading reference documentation...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={24} style={{ marginBottom: '0.2rem' }} />
                          <span style={{ fontWeight: 500 }}>Click to upload reference documentation</span>
                        </>
                      )}
                      <span style={{ fontSize: '0.72rem', opacity: 0.8 }}>Accepts: .txt, .md, .docx, .pdf</span>
                    </label>
                    <div className="ds-uploaded-files">
                      {stagedFiles.map((file, idx) => (
                        <div key={idx} className="ds-file-chip">
                          <div className="ds-file-info">
                            <FileText size={14} style={{ color: 'var(--accent-purple)' }} />
                            <span className="ds-file-name" title={file.name}>{file.name}</span>
                          </div>
                          <button 
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            title="Remove Document"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Generate Trigger */}
                  <button 
                    className="ds-generate-btn"
                    disabled={isGeneratingAll || documentSections.length === 0}
                    onClick={generateFullDocument}
                  >
                    <Sparkles size={16} />
                    <span>Generate Full Documentation</span>
                  </button>

                  {/* Save Template Trigger */}
                  <button 
                    type="button"
                    className="ds-save-tpl-btn"
                    disabled={isGeneratingAll || documentSections.length === 0}
                    onClick={() => {
                      setSaveTplName(documentTitle);
                      setSaveTplDesc(documentDescription);
                      setSaveTplIndustry(documentIndustry || (domain === 'development' ? 'IT' : 'Corporate'));
                      setSaveTplIcon(selectedTemplate?.icon || 'Briefcase');
                      setShowSaveModal(true);
                    }}
                  >
                    <FileText size={16} />
                    <span>Save Configuration as Template</span>
                  </button>
                </div>
              </div>

              <div className="ds-nav-row" style={{ marginTop: '2.5rem' }}>
                <button 
                  className="ds-nav-btn" 
                  onClick={() => {
                    if (domain === 'administration' || projects.length === 0) {
                      setCurrentStep(1);
                    } else {
                      setCurrentStep(2);
                    }
                  }}
                >
                  <ArrowLeft size={16} />
                  <span>Back</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: REVIEW & FINALIZE DRAFT */}
          {currentStep === 4 && (
            <div className="ds-review-layout">
              <h2 className="ds-step-title">Review Generated Documentation</h2>
              <p className="ds-step-subtitle">Read and review generated draft contents. Confirm finalization warning modal before editing.</p>

              {/* Compiling / Shimmer Loader */}
              {isGeneratingAll && (
                <div className="ds-progress-bar">
                  <div className="ds-progress-header">
                    <span>Drafting in progress...</span>
                    <span>{progressPercent}% Complete ({completedSections}/{totalSections} sections)</span>
                  </div>
                  <div className="ds-progress-track">
                    <div className="ds-progress-fill" style={{ width: `${progressPercent}%` }} />
                  </div>
                </div>
              )}

              {/* tactile paper review container */}
              <div className="ds-paper">
                <div className="ds-paper-title">{interpolateText(documentTitle, fieldsData)}</div>
                
                {Object.values(fieldsData).some(v => v.trim() !== '') && (
                  <div className="docgen-paper-meta-grid" style={{ marginBottom: '2rem' }}>
                    {Object.entries(fieldsData).map(([key, val]) => {
                      if (!val) return null;
                      return (
                        <div key={key} className="docgen-paper-meta-item">
                          <span className="docgen-paper-meta-label">{formatLabel(key)}:</span>
                          <span className="docgen-paper-meta-value">{val}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {documentSections.map((section, idx) => (
                  <div key={idx} className="ds-paper-section">
                    <h3>{interpolateText(section.name, fieldsData)}</h3>
                    
                    {section.status === 'generating' ? (
                      <div className="ds-shimmer">
                        <div className="ds-shimmer-line w40" />
                        <div className="ds-shimmer-line w100" />
                        <div className="ds-shimmer-line w90" />
                        <div className="ds-shimmer-line w80" />
                      </div>
                    ) : section.content ? (
                      <div className="ds-paper-section-content">
                        <ReactMarkdown 
                          remarkPlugins={[remarkGfm]}
                          components={{
                            table: ({children}) => <div className="table-wrapper" style={{ margin: '1rem 0' }}><table>{children}</table></div>
                          }}
                        >
                          {preprocessMarkdown(section.content)}
                        </ReactMarkdown>
                      </div>
                    ) : (
                      <p style={{ fontStyle: 'italic', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        No draft content compiled.
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {!isGeneratingAll && (
                <div className="ds-review-actions">
                  <button 
                    className="ds-review-btn edit-btn" 
                    onClick={() => setShowEditWarning(true)}
                  >
                    <Edit3 size={16} />
                    <span>Edit Specifications</span>
                  </button>

                  <button 
                    className="ds-review-btn finalize"
                    onClick={() => handleFinalizeAndEnhance(false)}
                    style={{ background: 'var(--text-muted)', color: '#fff' }}
                  >
                    <Check size={16} />
                    <span>Direct Export (No Enhance)</span>
                  </button>

                  <button 
                    className="ds-review-btn finalize"
                    onClick={() => handleFinalizeAndEnhance(true)}
                  >
                    <Sparkles size={16} />
                    <span>Enhance & Finalize</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 5: ENHANCED FINALIZATION & EXPORT PACKAGE */}
          {currentStep === 5 && (
            <div className="ds-export-center">
              <div className="ds-export-icon" style={{ backgroundColor: enhancedDocument ? 'rgba(109, 91, 142, 0.1)' : 'rgba(16, 185, 129, 0.1)', color: enhancedDocument ? 'var(--accent-purple)' : '#10b981' }}>
                {enhancedDocument ? <Sparkles size={36} /> : <Check size={36} />}
              </div>
              <h2 className="ds-step-title">
                {enhancedDocument ? 'Document Finalized & Enhanced!' : 'Document Finalized!'}
              </h2>
              
              {isEnhancing ? (
                <div className="ds-enhancing-status">
                  <Loader2 size={18} className="animate-spin" />
                  <span>Enhancement Engine is organizing schemas, generating charts & rendering high-fidelity tables...</span>
                </div>
              ) : (
                <p className="ds-step-subtitle">
                  {enhancedDocument 
                    ? 'The LLM has successfully enhanced structural outlines, tables, and text system architectures.'
                    : 'The standard finalized document structure is ready for immediate export package downloads.'}
                </p>
              )}

              {/* Real-time Document Preview sheet */}
              <div className="ds-paper">
                <div className="ds-paper-title">{interpolateText(documentTitle, fieldsData)} {enhancedDocument ? '(Enhanced)' : ''}</div>
                {documentSections.map((section, idx) => (
                  <div key={idx} className="ds-paper-section">
                    <h3>{interpolateText(section.name, fieldsData)}</h3>
                    <div className="ds-paper-section-content">
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          table: ({children}) => <div className="table-wrapper" style={{ margin: '1rem 0' }}><table>{children}</table></div>
                        }}
                      >
                        {preprocessMarkdown(section.content)}
                      </ReactMarkdown>
                    </div>
                  </div>
                ))}
              </div>

              {!isEnhancing && (
                <div className="ds-export-btns">
                  {enhancedDocument && (
                    <button 
                      className="ds-export-btn"
                      style={{ border: '1px dashed var(--accent-purple)', color: 'var(--accent-purple)' }}
                      onClick={handleRevertToOriginal}
                      disabled={exportLoading !== null}
                    >
                      <RefreshCw size={16} />
                      <span>Revert to Original Draft</span>
                    </button>
                  )}

                  <button 
                    className="ds-export-btn"
                    onClick={() => exportDocument('docx')}
                    disabled={exportLoading !== null}
                  >
                    {exportLoading === 'docx' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    <span>Download Word (.docx)</span>
                  </button>

                  <button 
                    className="ds-export-btn"
                    onClick={() => exportDocument('xlsx')}
                    disabled={exportLoading !== null}
                  >
                    {exportLoading === 'xlsx' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    <span>Download Excel (.xlsx)</span>
                  </button>

                  <button 
                    className="ds-export-btn primary"
                    onClick={() => exportDocument('pdf')}
                    disabled={exportLoading !== null}
                  >
                    {exportLoading === 'pdf' ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
                    <span>Download PDF</span>
                  </button>
                </div>
              )}

              <div className="ds-nav-row" style={{ justifyContent: 'center', marginTop: '3rem' }}>
                <button 
                  className="ds-nav-btn"
                  onClick={() => {
                    setCurrentStep(1);
                    setDomain('');
                    setSelectedProjectId('');
                    setCustomSectionTitles([]);
                    setDocumentSections([]);
                  }}
                >
                  <span>Start New Session</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </main>

      {/* EDIT DRAFT WARNING MODAL */}
      {showEditWarning && (
        <div className="ds-modal-overlay">
          <div className="ds-modal">
            <h3>⚠️ Warning: Loss of Changes</h3>
            <p>
              Before returning to the edit setup, note that editing section templates will require generating 
              the portions of documentation again. Because LLMs operate probabilistically, the overall consistency, 
              verbiage, and context structures might differ from this current session's generated state.
            </p>
            <div className="ds-modal-actions">
              <button className="ds-modal-btn" onClick={() => setShowEditWarning(false)}>
                Cancel
              </button>
              <button className="ds-modal-btn danger" onClick={handleConfirmEdit}>
                Confirm & Back to Setup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAVE TEMPLATE MODAL */}
      {showSaveModal && (
        <div className="ds-modal-overlay">
          <div className="ds-modal" style={{ maxWidth: '500px' }}>
            <h3>💾 Save Document Blueprint as Template</h3>
            <p style={{ marginBottom: '1rem' }}>
              Save this setup (title, description, dynamic variables, and section layout) as a reusable blueprint template.
            </p>
            {saveSuccessMsg ? (
              <div style={{ padding: '1rem', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderRadius: '8px', textAlign: 'center', fontWeight: 'bold', marginBottom: '1rem' }}>
                ✓ {saveSuccessMsg}
              </div>
            ) : (
              <form onSubmit={handleSaveTemplateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                <div className="ds-form-group">
                  <label>Template Name</label>
                  <input 
                    type="text" 
                    required 
                    value={saveTplName} 
                    onChange={(e) => setSaveTplName(e.target.value)} 
                    placeholder="e.g. Acme Software Architecture plan"
                  />
                </div>
                <div className="ds-form-group">
                  <label>Description</label>
                  <textarea 
                    value={saveTplDesc} 
                    onChange={(e) => setSaveTplDesc(e.target.value)} 
                    placeholder="Brief outline of the template's purpose..."
                    style={{ minHeight: '60px', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '0.5rem', background: 'var(--bg-surface)', color: 'var(--text-main)', fontFamily: 'inherit' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                  <div className="ds-form-group">
                    <label>Industry</label>
                    <select value={saveTplIndustry} onChange={(e) => setSaveTplIndustry(e.target.value)}>
                      <option value="IT">IT (Technical)</option>
                      <option value="Healthcare">Healthcare</option>
                      <option value="Banking">Banking</option>
                      <option value="Legal">Legal</option>
                      <option value="HR">HR</option>
                      <option value="Finance">Finance</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="ds-form-group">
                    <label>Visual Icon</label>
                    <select value={saveTplIcon} onChange={(e) => setSaveTplIcon(e.target.value)}>
                      <option value="Briefcase">Briefcase</option>
                      <option value="Code2">Code/Technical</option>
                      <option value="Shield">Shield/Compliance</option>
                      <option value="FileText">FileText</option>
                      <option value="User">User/HR</option>
                      <option value="Landmark">Landmark/Corporate</option>
                    </select>
                  </div>
                </div>
                
                <div style={{ marginTop: '0.5rem', background: 'var(--bg-linen)', padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ fontSize: '0.78rem', display: 'block', marginBottom: '0.3rem', color: 'var(--text-main)' }}>Variables ({currentFields.length})</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                    {currentFields.map(f => (
                      <span key={f.key} style={{ fontSize: '0.7rem', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-muted)' }}>
                        {f.label}
                      </span>
                    ))}
                    {currentFields.length === 0 && <span style={{ fontSize: '0.7rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>No variables defined</span>}
                  </div>
                </div>

                <div className="ds-modal-actions" style={{ marginTop: '1rem' }}>
                  <button type="button" className="ds-modal-btn" onClick={() => setShowSaveModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="ds-modal-btn primary" disabled={isSavingTpl} style={{ background: 'var(--accent-purple)', color: '#fff', borderColor: 'var(--accent-purple)' }}>
                    {isSavingTpl ? 'Saving Template...' : 'Confirm & Save'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
