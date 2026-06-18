// Cognitive AI - Premium Editorial Workspace (v1.0.1)
import React, { useState, useEffect, useRef } from 'react';
import {
  Plus, MessageSquare, LogOut, Settings, Loader2, Send, Search,
  ChevronRight, ChevronLeft, ArrowRight, FileText, Folder, LayoutPanelLeft,
  Code2, Palette, MoreHorizontal, User, ChevronDown, Upload, X, Trash2, Edit3,
  Copy, RotateCcw, ThumbsUp, ThumbsDown, Shield, Sun, Moon, Flame, Sparkles, Monitor
} from 'lucide-react';
import AdminPanel from './AdminPanel';
import DocGenWorkspace from './DocGenWorkspace';
import { motion, AnimatePresence } from 'framer-motion';
import Auth from './Auth';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneLight, oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import FileTree from './FileTree';

// ==========================================
// SECURITY & INTERCEPTOR LAYER
// ==========================================

// 1. Silence all console logs in browser inspect
window.console.log = () => {};
window.console.warn = () => {};
window.console.info = () => {};
window.console.error = () => {};

// 2. Base64 Obfuscation for local storage to prevent plain text data in Inspect Application Tab
const secureObfuscate = (value: string): string => {
  try {
    return btoa(unescape(encodeURIComponent(value)));
  } catch (e) {
    return value;
  }
};

const secureDeobfuscate = (value: string | null): string | null => {
  if (!value) return null;
  try {
    return decodeURIComponent(escape(atob(value)));
  } catch (e) {
    return value;
  }
};

const originalGetItem = localStorage.getItem.bind(localStorage);
const originalSetItem = localStorage.setItem.bind(localStorage);

localStorage.getItem = (key: string): string | null => {
  const raw = originalGetItem(key);
  return secureDeobfuscate(raw);
};

localStorage.setItem = (key: string, value: string): void => {
  originalSetItem(key, secureObfuscate(value));
};

// 3. Global Fetch interceptor to automatically route session_token via x-user-id header
const originalFetch = window.fetch;
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const options = init || {};
  const headers = new Headers(options.headers || {});
  
  const xUserId = headers.get('x-user-id');
  if (xUserId) {
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const userObj = JSON.parse(userStr);
        if (userObj && userObj.session_token) {
          headers.set('x-user-id', userObj.session_token);
        }
      }
    } catch (e) {}
  }
  options.headers = headers;
  return originalFetch(input, options);
};

const MessageCopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = React.useState(false);
  const handleCopy = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        textArea.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Copy failed', error);
    }
  };
  return (
    <button onClick={handleCopy} title="Copy everything" className={copied ? 'text-green-500' : ''}>
      {copied ? <span style={{ fontSize: '10px', fontWeight: 600 }}>COPIED!</span> : <Copy size={16} />}
    </button>
  );
};

// ==========================================
// PREMIUM CHAT SCROLLER NAVIGATOR (MINIMAP)
// ==========================================
interface ChatScrollerNavigatorProps {
  messages: Array<{ role: string; content: string }>;
  isProject?: boolean;
}

const ChatScrollerNavigator: React.FC<ChatScrollerNavigatorProps> = ({ messages, isProject = false }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const containerSelector = isProject ? '.messages-area-project' : '.messages-area';
  const prefix = isProject ? 'project-msg-' : 'msg-';

  // Filter only user messages for navigation
  const userMessages = messages
    .map((msg, idx) => ({ ...msg, idx }))
    .filter(m => m.role === 'user');

  useEffect(() => {
    const area = document.querySelector(containerSelector);
    if (!area) return;

    const handleScroll = () => {
      const areaRect = area.getBoundingClientRect();
      const areaCenter = areaRect.top + areaRect.height / 2;

      let closestIdx: number | null = null;
      let minDistance = Infinity;

      userMessages.forEach(({ idx }) => {
        const el = document.getElementById(`${prefix}${idx}`);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const elCenter = rect.top + rect.height / 2;
        const distance = Math.abs(elCenter - areaCenter);
        if (distance < minDistance) {
          minDistance = distance;
          closestIdx = idx;
        }
      });

      if (closestIdx !== null) {
        setActiveIdx(closestIdx);
      }
    };

    area.addEventListener('scroll', handleScroll);
    handleScroll();

    const timeoutId = setTimeout(handleScroll, 150);

    return () => {
      area.removeEventListener('scroll', handleScroll);
      clearTimeout(timeoutId);
    };
  }, [messages, containerSelector, prefix, userMessages.length]);

  if (userMessages.length <= 1) return null;

  const handleJump = (idx: number) => {
    const el = document.getElementById(`${prefix}${idx}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setActiveIdx(idx);
    }
  };

  return (
    <div 
      className="chat-scroller-container"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <AnimatePresence>
        {isHovered && (
          <motion.div 
            className="chat-scroller-popover"
            initial={{ opacity: 0, x: 20, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 10, scale: 0.95 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
          >
            <div className="popover-title">Jump to Prompt</div>
            <div className="popover-list">
              {userMessages.map((msg, i) => {
                const isActive = activeIdx === msg.idx;
                const truncatedText = msg.content.length > 40 
                  ? msg.content.substring(0, 37) + '...' 
                  : msg.content;
                return (
                  <button
                    key={msg.idx}
                    className={`popover-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleJump(msg.idx)}
                  >
                    <span className="item-number">{i + 1}</span>
                    <span className="item-text">{truncatedText}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="scroller-bars-stack">
        {userMessages.map((msg) => {
          const isActive = activeIdx === msg.idx;
          return (
            <button
              key={msg.idx}
              className={`scroller-bar-btn ${isActive ? 'active' : ''}`}
              onClick={() => handleJump(msg.idx)}
              title={msg.content.substring(0, 30) + '...'}
            >
              <span className="scroller-bar-line" />
            </button>
          );
        })}
      </div>
    </div>
  );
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

export const getModelDisplayDetails = (rawName: string) => {
  const lower = rawName.toLowerCase();
  if (lower.includes('conai-orchestrator')) {
    return {
      name: 'CON-AI Multi-Agent Orchestrator',
      useCase: 'Deep Multi-Agent Coordination (DeepSeek-R1 Supervisor + specialized coders)'
    };
  }
  if (lower.includes('qwen2.5-coder')) {
    return {
      name: 'Qwen 2.5 Coder (14B)',
      useCase: 'Code generation, editing & tech structure'
    };
  }
  if (lower.includes('deepseek-coder-v2') || lower.includes('deepseek-coder')) {
    return {
      name: 'DeepSeek Coder V2 (16B)',
      useCase: 'Advanced programming, multi-file edits & systems architecture'
    };
  }
  if (lower.includes('deepseek-r1:14b')) {
    return {
      name: 'DeepSeek R1 (14B)',
      useCase: 'Deep reasoning, complex logic & clinical tasks'
    };
  }
  if (lower.includes('deepseek-r1')) {
    return {
      name: 'DeepSeek R1 (7B)',
      useCase: 'Logical reasoning, math & quick analysis'
    };
  }
  if (lower.includes('phi4') || lower.includes('phi-4')) {
    return {
      name: 'Phi-4 (14B)',
      useCase: 'Logic & algorithmic reasoning'
    };
  }
  if (lower.includes('llama3')) {
    return {
      name: 'Llama 3 (8B)',
      useCase: 'General dialogues & general drafting'
    };
  }
  if (lower.includes('glm5.1') || lower.includes('glm-5.1') || lower.includes('glm')) {
    return {
      name: 'GLM 5.1 (2B)',
      useCase: 'Multilingual tasks & summarization'
    };
  }
  if (lower.includes('gemma')) {
    return {
      name: 'Gemma 2 (9B)',
      useCase: 'Creative writing & fast-pace logic'
    };
  }
  if (lower.includes('mistral')) {
    return {
      name: 'Mistral (7B-Instruct)',
      useCase: 'Precise guidelines & summary actions'
    };
  }

  // Fallback: strip tags and namespaces
  const cleanName = rawName.split('/').pop()?.split(':')[0] || rawName;
  const friendlyName = cleanName
    .replace(/-7b|-8b|-13b|-70b|coder|instruct/g, '')
    .trim();
  const formattedName = friendlyName.charAt(0).toUpperCase() + friendlyName.slice(1);
  return {
    name: formattedName || cleanName,
    useCase: 'General offline AI assistance'
  };
};

interface Message {
  id?: string;
  role: 'user' | 'assistant';
  content: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  files: any[];
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [currentConversation, setCurrentConversation] = useState<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [thinkingStatus, setThinkingStatus] = useState<string>('');
  const [availableModels, setAvailableModels] = useState<string[]>([
    'llama3:latest',
    'deepseek-r1:7b',
    'deepseek-r1:14b',
    'deepseek-coder-v2:16b',
    'phi4:14b',
    'gemma4:e4b',
    'qwen2.5-coder:7b',
    'mistral:7b',
    'obulanik/Glm5.1:latest'
  ]);
  const [selectedModels, setSelectedModels] = useState<string[]>(['llama3:latest']);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [projectSidebarExpanded, setProjectSidebarExpanded] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [activeView, setActiveView] = useState<'chat' | 'projects' | 'project_detail' | 'admin' | 'docgen'>('chat');
  const [searchQuery, setSearchQuery] = useState('');
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [showUploadMenu, setShowUploadMenu] = useState(false);
  const [showSidebarUploadMenu, setShowSidebarUploadMenu] = useState(false);
  const [mentionedFileIds, setMentionedFileIds] = useState<string[]>([]);
  const [mentionDropdown, setMentionDropdown] = useState<{ visible: boolean; query: string; index: number }>({ visible: false, query: '', index: -1 });
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    
    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.indexOf("image") !== -1) {
        const file = item.getAsFile();
        if (file) {
          const uniqueName = `pasted_image_${Date.now()}_${i}.png`;
          const renamedFile = new File([file], uniqueName, { type: file.type });
          pastedFiles.push(renamedFile);
        }
      }
    }
    
    if (pastedFiles.length > 0) {
      e.preventDefault();
      setStagedFiles(prev => [...prev, ...pastedFiles]);
    }
  };

  // Project Management States
  const [projectSortBy, setProjectSortBy] = useState<'name' | 'activity'>('activity');
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editProjectName, setEditProjectName] = useState('');
  const [editingDescription, setEditingDescription] = useState(false);
  const [editProjectDescription, setEditProjectDescription] = useState('');
  const [projectConversations, setProjectConversations] = useState<any[]>([]);

  // Theme & Profile states
  const [theme, setTheme] = useState<'light' | 'dark' | 'warm' | 'moonlight' | 'system'>(() => {
    const saved = localStorage.getItem('theme');
    return (saved as any) || 'light';
  });
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isSystemDark, setIsSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  


  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Monitor system dark mode changes
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setIsSystemDark(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  // Theme application logic
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = (t: string) => {
      if (t === 'system') {
        const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.setAttribute('data-theme', isDark ? 'dark' : 'light');
      } else {
        root.setAttribute('data-theme', t);
      }
    };
    applyTheme(theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Click outside to close profile dropdown
  useEffect(() => {
    if (!showProfileMenu) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const footer = document.querySelector('.sidebar-footer');
      if (footer && !footer.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [showProfileMenu]);

  const isDarkActive = theme === 'dark' || theme === 'moonlight' || (theme === 'system' && isSystemDark);
  const syntaxStyle = isDarkActive ? oneDark : oneLight;

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const u = JSON.parse(savedUser);
      setUser(u);
    }
    fetchModels();
  }, []);

  useEffect(() => {
    if (user) {
      fetchProjects();
      fetchConversations();
    }
  }, [user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchModels = async () => {
    try {
      const res = await fetch('/api/models');
      const data = await res.json();
      if (data && data.length > 0) {
        const names = data.map((m: any) => m.name).filter((name: string) => {
          const lower = name.toLowerCase();
          if (lower.includes('glm-5.1:cloud')) return false;
          if (lower.includes('bge') || lower.includes('mxxbai') || lower.includes('mxbai')) return false;
          return !lower.includes('glm') || lower.includes('obulanik/glm');
        });
        setAvailableModels(names);
        // If current selected model is not in the new list, update it
        if (!names.includes(selectedModels[0])) {
          setSelectedModels([names[0]]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch models');
    }
  };

  const fetchProjects = async () => {
    try {
      const res = await fetch('/api/projects', {
        headers: { 'x-user-id': user.user_id }
      });
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error('Failed to fetch projects');
    }
  };

  const fetchConversations = async () => {
    try {
      const res = await fetch('/api/conversations', {
        headers: { 'x-user-id': user.user_id }
      });
      const data = await res.json();
      setConversations(data);
    } catch (err) {
      console.error('Failed to fetch conversations');
    }
  };

  const createNewProject = async () => {
    const name = prompt('Project Name:');
    if (!name) return;
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': user.user_id
        },
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      setProjects(prev => [data, ...prev]);
      setCurrentProject(data);
      setActiveView('project_detail');
    } catch (err) {
      console.error('Failed to create project');
    }
  };

  const handleDeleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this chat?')) return;
    try {
      const res = await fetch(`/api/conversations/${id}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user.user_id }
      });
      if (res.ok) {
        setConversations(prev => prev.filter(c => c.id !== id));
        if (currentConversation?.id === id) {
          setCurrentConversation(null);
          setMessages([]);
        }
      }
    } catch (err) {
      console.error('Failed to delete conversation');
    }
  };

  const handleEditConversation = async (e: React.MouseEvent, id: string, oldTitle: string) => {
    e.stopPropagation();
    const newTitle = prompt('New Chat Title:', oldTitle);
    if (!newTitle || newTitle === oldTitle) return;
    try {
      const res = await fetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': user.user_id
        },
        body: JSON.stringify({ title: newTitle })
      });
      if (res.ok) {
        setConversations(prev => prev.map(c => c.id === id ? { ...c, title: newTitle } : c));
        if (currentConversation?.id === id) {
          setCurrentConversation((prev: any) => prev ? { ...prev, title: newTitle } : null);
        }
      }
    } catch (err) {
      console.error('Failed to update conversation');
    }
  };

  const selectProject = async (project: Project) => {
    setCurrentProject(project);
    setActiveView('project_detail');

    // Find the latest conversation for this project and load it
    const projectConv = conversations.find(c => c.project_id === project.id);
    if (projectConv) {
      selectConversation(projectConv);
    } else {
      setMessages([]);
      setCurrentConversation(null);
    }
  };

  const handleUpdateProject = async (projectId: string, updates: { name?: string; description?: string }) => {
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': user!.user_id
        },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const updated = await res.json();
        setProjects(prev => prev.map(p => p.id === projectId ? updated : p));
        if (currentProject?.id === projectId) {
          setCurrentProject(updated);
        }
        setEditingProjectId(null);
        setEditingDescription(false);
      }
    } catch (err) {
      console.error('Failed to update project');
    }
  };

  const handleDeleteProject = async (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this project? This will delete all files and conversations associated with it.')) return;

    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user!.user_id }
      });
      if (res.ok) {
        setProjects(prev => prev.filter(p => p.id !== projectId));
        if (currentProject?.id === projectId) {
          setCurrentProject(null);
          setActiveView('chat');
        }
      }
    } catch (err) {
      console.error('Failed to delete project');
    }
  };

  const getSortedProjects = () => {
    return [...projects]
      .filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .sort((a, b) => {
        if (projectSortBy === 'name') {
          return a.name.localeCompare(b.name);
        } else {
          // Sort by activity (updated_at)
          return new Date((b as any).updated_at).getTime() - new Date((a as any).updated_at).getTime();
        }
      });
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!currentProject) return;
    if (!confirm('Are you sure you want to delete this file?')) return;

    try {
      const res = await fetch(`/api/projects/${currentProject.id}/files/${fileId}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user.user_id }
      });
      if (res.ok) {
        // Refresh project data
        const updatedRes = await fetch(`/api/projects/${currentProject.id}`, {
          headers: { 'x-user-id': user.user_id }
        });
        const updatedProject = await updatedRes.json();
        setCurrentProject(updatedProject);
        setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
      }
    } catch (err) {
      console.error('Failed to delete file');
    }
  };

  const selectConversation = async (conv: any) => {
    setCurrentConversation(conv);
    setLoading(true);
    try {
      const res = await fetch(`/api/conversations/${conv.id}`, {
        headers: { 'x-user-id': user.user_id }
      });
      const data = await res.json();
      setCurrentConversation(data);
      setMessages(data.messages || []);
    } catch (err) {
      console.error('Failed to load conversation');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (manualInput?: string) => {
    if (loading) return; // Absolutely prevent duplicate submissions while loading
    const messageContent = manualInput || input;
    if (!messageContent.trim() || !user) return;

    let convId = currentConversation?.id;

    if (!convId) {
      try {
        const res = await fetch('/api/conversations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': user.user_id
          },
          body: JSON.stringify({
            title: messageContent.slice(0, 30),
            project_id: currentProject?.id || null,
            selected_model: selectedModels[0] || ''
          })
        });
        const newConv = await res.json();
        setCurrentConversation(newConv);
        setConversations(prev => [newConv, ...prev]);
        convId = newConv.id;
      } catch (err) {
        console.error('Failed to create conversation');
        return;
      }
    }

    const filesToUpload = [...stagedFiles];

    const userMsg: Message = { role: 'user', content: messageContent };
    setMessages(prev => [...prev, userMsg]);
    if (!manualInput) setInput('');
    setStagedFiles([]); // Clear attachments after sending
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    setLoading(true);
    setThinkingStatus('Analyzing query & preparing context...');

    // Upload files if any are staged
    if (filesToUpload.length > 0) {
      setThinkingStatus('Uploading attachments...');
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        const formData = new FormData();
        formData.append('file', file);
        try {
          const uploadRes = await fetch(`/api/files/upload/${convId}`, {
            method: 'POST',
            headers: { 'x-user-id': user.user_id },
            body: formData
          });
          const uploadData = await uploadRes.json();
          // Update the current conversation with the newly uploaded file details
          setCurrentConversation((prev: any) => {
            if (!prev) return prev;
            const existingFiles = prev.files || [];
            const newFileObj = {
              id: uploadData.id,
              filename: uploadData.filename,
              file_type: file.type,
              status: uploadData.status
            };
            return {
              ...prev,
              files: [...existingFiles, newFileObj]
            };
          });
        } catch (err) {
          console.error(`Failed to upload ${file.name}`, err);
        }
      }
    }

    const thinkingSteps = [
      'Reading documents & retrieving key facts...',
      'Running local semantic search...',
      'Engaging deep local GPU reasoning...',
      'Structuring clinical-grade accurate response...',
      'Patience please, completing drafting stages...'
    ];
    let currentStep = 0;
    const statusTimer = setInterval(() => {
      if (currentStep < thinkingSteps.length) {
        setThinkingStatus(thinkingSteps[currentStep]);
        currentStep++;
      }
    }, 4000);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': user.user_id
        },
        body: JSON.stringify({
          conversation_id: convId,
          message: userMsg.content,
          models: selectedModels,
          project_file_ids: mentionedFileIds,
          disable_safety: true
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'The request took too long or the server is overloaded.');
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No reader');

      let assistantMsg: Message = { role: 'assistant', content: '' };
      setMessages(prev => [...prev, assistantMsg]);
      setThinkingStatus('');

      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        assistantMsg.content += decoder.decode(value);
        setMessages(prev => [...prev.slice(0, -1), { ...assistantMsg }]);
      }
      setMentionedFileIds([]); // Clear mentions after sending
    } catch (err: any) {
      console.error(err);
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ **Inference Exception**: ${err.message || 'The server took too long to respond. The input might have overloaded the prompt context.'} \n\n*Tip: If you are sending very long texts or large files, try splitting them into smaller questions to prevent GPU context timeouts.*`
        }
      ]);
    } finally {
      setLoading(false);
      setThinkingStatus('');
      clearInterval(statusTimer);
    }
  };

  const handleFileUpload = async (files: FileList | File[] | null) => {
    if (!files || !user) return;

    // For projects, we support folder uploads
    if (activeView === 'project_detail' && currentProject) {
      setLoading(true);
      try {
        const formData = new FormData();
        const fileArray = Array.isArray(files) ? files : Array.from(files);
        fileArray.forEach(f => formData.append('files', f));

        // If we have paths (for folder uploads), send them
        const paths = fileArray.map(f => (f as any).webkitRelativePath || f.name);
        formData.append('x_paths', JSON.stringify(paths));

        const res = await fetch(`/api/projects/${currentProject.id}/upload`, {
          method: 'POST',
          headers: { 'x-user-id': user.user_id },
          body: formData
        });
        if (res.ok) {
          fetchProjects(); // Refresh project data to show new files
        }
      } catch (err) {
        console.error('Upload failed', err);
      } finally {
        setLoading(false);
      }
      return;
    }

    let convId = currentConversation?.id;
    if (!convId) {
      try {
        const res = await fetch('/api/conversations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': user.user_id
          },
          body: JSON.stringify({
            title: "New Upload",
            project_id: currentProject?.id || null,
            selected_model: selectedModels[0] || ''
          })
        });
        const newConv = await res.json();
        setCurrentConversation(newConv);
        setConversations(prev => [newConv, ...prev]);
        convId = newConv.id;
      } catch (err) {
        console.error('Failed to create conversation for upload');
        return;
      }
    }

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const formData = new FormData();
      formData.append('file', file);

      try {
        await fetch(`/api/files/upload/${convId}`, {
          method: 'POST',
          headers: { 'x-user-id': user.user_id },
          body: formData
        });
      } catch (err) {
        console.error(`Failed to upload ${file.name}`);
      }
    }

    if (convId) {
      const res = await fetch(`/api/conversations/${convId}`, {
        headers: { 'x-user-id': user.user_id }
      });
      const data = await res.json();
      setMessages(data.messages || []);
      // Refresh current project to get new files
      if (currentProject) fetchProjects();
    }
  };

  const buildFileTree = (files: any[]) => {
    const root: any[] = [];
    const map: { [key: string]: any } = {};

    files.forEach(file => {
      map[file.id] = { ...file, children: [] };
    });

    files.forEach(file => {
      if (file.parent_id && map[file.parent_id]) {
        map[file.parent_id].children.push(map[file.id]);
      } else {
        root.push(map[file.id]);
      }
    });

    return root;
  };

  const handleLogin = (userData: any) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/logout', {
        method: 'POST',
        headers: { 'x-user-id': user?.user_id || '' }
      });
    } catch (err) {
      // Ignore network errors on logout
    }
    setUser(null);
    localStorage.removeItem('user');
    setProjects([]);
    setConversations([]);
    setMessages([]);
    setCurrentConversation(null);
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setInput(val);
    e.target.style.height = 'auto';
    e.target.style.height = `${e.target.scrollHeight}px`;

    // Detect @ for mention
    const cursorPosition = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursorPosition);
    const lastAtSymbol = textBeforeCursor.lastIndexOf('@');

    if (lastAtSymbol !== -1 && activeView === 'project_detail') {
      const query = textBeforeCursor.slice(lastAtSymbol + 1);
      if (!query.includes(' ')) {
        setMentionDropdown({ visible: true, query, index: lastAtSymbol });
      } else {
        setMentionDropdown({ visible: false, query: '', index: -1 });
      }
    } else {
      setMentionDropdown({ visible: false, query: '', index: -1 });
    }
  };

  const handleFileDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const items = Array.from(e.dataTransfer.items);
    const files: File[] = [];

    const traverseEntry = async (entry: any, path = "") => {
      if (entry.isFile) {
        const file = await new Promise<File>((resolve) => entry.file(resolve));
        Object.defineProperty(file, 'webkitRelativePath', {
          value: path + file.name,
          writable: false
        });
        files.push(file);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const entries = await new Promise<any[]>((resolve) => reader.readEntries(resolve));
        for (const child of entries) {
          await traverseEntry(child, path + entry.name + "/");
        }
      }
    };

    for (const item of items) {
      const entry = (item as any).webkitGetAsEntry();
      if (entry) {
        await traverseEntry(entry);
      }
    }

    if (files.length > 0) {
      if (activeView === 'project_detail' && currentProject) {
        // If dropped in chat, we might want to mention them instead of just uploading
        // But for simplicity, we upload them and add their future IDs to mentions
        // For now, let's just handle the upload and we'll add logic to mention them after upload
        handleFileUpload(files);

        // If they are already in the project, we can mention them immediately
        const projectFiles = currentProject.files || [];
        const droppedFileNames = files.map(f => f.name);
        const existingFileIds = projectFiles
          .filter(pf => droppedFileNames.includes(pf.name))
          .map(pf => pf.id);

        if (existingFileIds.length > 0) {
          setMentionedFileIds(prev => Array.from(new Set([...prev, ...existingFileIds])));
        }
      } else {
        // Normal staged files for generic chat
        // setStagedFiles(prev => [...prev, ...files]); // Removed stagedFiles state in previous turn, adding back if needed or using a different logic
      }
    }
  };

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div className="app-container">
      <aside className={`sidebar ${sidebarExpanded ? 'expanded' : 'collapsed'}`}>
        <div className="sidebar-header">
          {sidebarExpanded && <div className="brand-name">CON AI</div>}
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarExpanded(!sidebarExpanded)}
          >
            <LayoutPanelLeft size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <button className={`nav-item ${activeView === 'chat' ? 'active' : ''}`} onClick={() => { setActiveView('chat'); setCurrentConversation(null); setMessages([]); setCurrentProject(null); }}>
            <Plus size={20} />
            {sidebarExpanded && <span>New chat</span>}
          </button>
          <button className="nav-item" onClick={() => setShowSearch(true)}>
            <Search size={20} />
            {sidebarExpanded && <span>Search</span>}
          </button>
          <button
            className={`nav-item ${activeView === 'chat' && currentConversation ? 'active' : ''}`}
            onClick={() => setActiveView('chat')}
          >
            <MessageSquare size={20} />
            {sidebarExpanded && <span>Chats</span>}
          </button>
          <button
            className={`nav-item ${activeView === 'projects' ? 'active' : ''}`}
            onClick={() => setActiveView('projects')}
          >
            <Folder size={20} />
            {sidebarExpanded && <span>Projects</span>}
          </button>
          <button
            className={`nav-item ${activeView === 'docgen' ? 'active' : ''}`}
            onClick={() => setActiveView('docgen')}
          >
            <Sparkles size={20} />
            {sidebarExpanded && <span>Doc Studio</span>}
          </button>

          {user?.role === 'admin' && (
            <button
              className={`nav-item ${activeView === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveView('admin')}
            >
              <Shield size={20} />
              {sidebarExpanded && <span>Admin Panel</span>}
            </button>
          )}

          {sidebarExpanded && (
            <div className="recents-section">
              <div className="nav-section-title">
                {activeView === 'project_detail' && currentProject ? 'Project History' : 'Recents'}
              </div>

              {activeView === 'project_detail' && currentProject && (
                <button
                  className="new-chat-sidebar-btn"
                  onClick={() => { setMessages([]); setCurrentConversation(null); }}
                >
                  <Plus size={16} />
                  <span>New project chat</span>
                </button>
              )}

              <div className="recents-list">
                {(activeView === 'project_detail' && currentProject
                  ? conversations.filter(c => c.project_id === currentProject.id)
                  : conversations.filter(c => !c.project_id)
                ).slice(0, 15).map(c => (
                  <div
                    key={c.id}
                    className={`recent-item group ${currentConversation?.id === c.id ? 'active' : ''}`}
                    onClick={() => selectConversation(c)}
                  >
                    <span className="recent-title">{c.title}</span>
                    <div className="recent-actions opacity-0 group-hover:opacity-100 flex gap-1">
                      <button
                        onClick={(e) => handleEditConversation(e, c.id, c.title)}
                        className="p-1 hover:text-main"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        onClick={(e) => handleDeleteConversation(e, c.id)}
                        className="p-1 hover:text-red-500"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </nav>

        <div className="sidebar-footer" style={{ position: 'relative' }}>
          <div
            className={`user-profile ${showProfileMenu ? 'active' : ''}`}
            onClick={() => setShowProfileMenu(!showProfileMenu)}
          >
            <div className="user-avatar">{user.username[0].toUpperCase()}</div>
            {sidebarExpanded && (
              <div className="user-info">
                <div className="user-name">{user.username}</div>
                <div className="user-plan">Pro plan</div>
              </div>
            )}
            {sidebarExpanded && <ChevronDown size={14} className={`profile-chevron ${showProfileMenu ? 'rotated' : ''}`} />}
          </div>

          <AnimatePresence>
            {showProfileMenu && (
              <motion.div
                className="profile-menu"
                initial={{ opacity: 0, y: 15, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 15, scale: 0.95 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
              >
                <div className="profile-menu-header">
                  <div className="profile-menu-avatar">{user.username[0].toUpperCase()}</div>
                  <div className="profile-menu-details">
                    <div className="profile-menu-name">{user.username}</div>
                    <div className="profile-menu-email">{user.email || `${user.username}@conai.dev`}</div>
                  </div>
                </div>

                <div className="profile-menu-divider" />

                <div className="profile-menu-section">
                  <div className="profile-menu-section-title">
                    <Palette size={12} style={{ marginRight: '4px' }} />
                    <span>Theme</span>
                  </div>
                  <div className="theme-selector-grid">
                    <button
                      className={`theme-btn ${theme === 'light' ? 'active' : ''}`}
                      onClick={() => setTheme('light')}
                      title="Light Mode"
                    >
                      <Sun size={14} />
                      <span>Light</span>
                    </button>
                    <button
                      className={`theme-btn ${theme === 'dark' ? 'active' : ''}`}
                      onClick={() => setTheme('dark')}
                      title="Dark Mode"
                    >
                      <Moon size={14} />
                      <span>Dark</span>
                    </button>
                    <button
                      className={`theme-btn ${theme === 'warm' ? 'active' : ''}`}
                      onClick={() => setTheme('warm')}
                      title="Warm Mode"
                    >
                      <Flame size={14} />
                      <span>Warm</span>
                    </button>
                    <button
                      className={`theme-btn ${theme === 'moonlight' ? 'active' : ''}`}
                      onClick={() => setTheme('moonlight')}
                      title="Moonlight Mode"
                    >
                      <Sparkles size={14} />
                      <span>Moon</span>
                    </button>
                    <button
                      className={`theme-btn ${theme === 'system' ? 'active' : ''}`}
                      onClick={() => setTheme('system')}
                      title="System Theme"
                    >
                      <Monitor size={14} />
                      <span>System</span>
                    </button>
                  </div>
                </div>


                <div className="profile-menu-divider" />

                <button className="profile-logout-btn" onClick={handleLogout}>
                  <LogOut size={14} />
                  <span>Log out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </aside>

      <main className="main-content">
        {activeView === 'chat' && (
          <>
            <header className="main-header">
              <div className="chat-title-wrapper">
                <span className="chat-title">
                  {currentConversation?.title || 'New chat'}
                </span>
                <ChevronDown size={16} className="text-muted" />
              </div>
            </header>

            <div className="chat-window">
              <ChatScrollerNavigator messages={messages} isProject={false} />
              <div className="messages-area">
                {messages.length === 0 ? (
                  <div className="empty-state">
                    <motion.h1
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      How can I help you?
                    </motion.h1>
                    <p>Start a new conversation or ask me anything.</p>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const conversationImages = currentConversation?.files?.filter((f: any) => 
                      f.file_type?.startsWith("image/") || 
                      f.filename?.endsWith(".png") || 
                      f.filename?.endsWith(".jpg") || 
                      f.filename?.endsWith(".jpeg") || 
                      f.filename?.endsWith(".webp")
                    ) || [];

                    return (
                      <div key={idx} id={`msg-${idx}`} className={`message ${msg.role} fade-in`}>
                        <div className="message-content">
                          {msg.role === 'user' ? (
                            <div>
                              <div>{msg.content}</div>
                              {idx === messages.findIndex(m => m.role === 'user') && conversationImages.length > 0 && (
                                <div className="message-attachments">
                                  {conversationImages.map((img: any, i: number) => (
                                    <img 
                                      key={img.id || i} 
                                      src={`/api/files/download/${img.id}?x-user-id=${user.user_id}`} 
                                      alt={img.filename} 
                                      className="message-attachment-image" 
                                      onClick={() => setPreviewImage(`/api/files/download/${img.id}?x-user-id=${user.user_id}`)}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                               code({ node, inline, className, children, ...props }: any) {
                                 const match = /language-(\w+)/.exec(className || '');
                                 const { ref, ...highlighterProps } = props;
                                 return !inline && match ? (
                                   <div className="code-block-wrapper">
                                     <div className="code-header">
                                       <span>{match[1]}</span>
                                       <MessageCopyButton text={String(children).replace(/\n$/, '')} />
                                     </div>
                                     <SyntaxHighlighter
                                       {...highlighterProps}
                                       children={String(children).replace(/\n$/, '')}
                                       style={syntaxStyle}
                                       language={match[1]}
                                       PreTag="div"
                                     />
                                   </div>
                                 ) : (
                                   <code {...highlighterProps} className={className}>
                                     {children}
                                   </code>
                                 );
                               },
                              hr: () => <hr className="editorial-hr" />,
                              table: ({ children }) => <div className="table-wrapper"><table>{children}</table></div>
                            }}
                          >
                            {preprocessMarkdown(msg.content)}
                          </ReactMarkdown>
                        )}
                      </div>
                      {msg.role === 'assistant' && (
                        <div className="message-actions">
                          <MessageCopyButton text={msg.content} />
                          <button onClick={() => {
                            const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
                            if (lastUserMsg) handleSend(lastUserMsg.content);
                          }} title="Retry"><RotateCcw size={16} /></button>
                        </div>
                      )}
                    </div>
                  );
                })
                )}
                {loading && thinkingStatus && (
                  <div className="message assistant thinking fade-in">
                    <div className="message-content">
                      <div className="thinking-indicator">
                        <Loader2 size={16} className="animate-spin" />
                        <span>{thinkingStatus}</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div className="input-area">
                <div className="input-container">
                  {stagedFiles.length > 0 && (
                    <div className="staged-files-bar">
                      {stagedFiles.map((file, i) => {
                        const isImage = file.type.startsWith('image/');
                        return (
                          <div key={i} className="staged-file-chip">
                            {isImage ? (
                              <img 
                                src={URL.createObjectURL(file)} 
                                alt={file.name} 
                                style={{ width: '20px', height: '20px', objectFit: 'cover', borderRadius: '4px' }} 
                              />
                            ) : (
                              <FileText size={14} />
                            )}
                            <span>{file.name}</span>
                            <button onClick={() => setStagedFiles(stagedFiles.filter((_, idx) => idx !== i))}>
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="input-row">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      placeholder="Ask anything..."
                      value={input}
                      onChange={handleTextareaChange}
                      onPaste={handlePaste}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      disabled={loading}
                    />
                  </div>
                  <div className="input-footer">
                    <div className="input-actions-left">
                      <label className="action-btn" title="Upload files">
                        <Plus size={20} />
                        <input type="file" multiple style={{ display: 'none' }} onChange={(e) => setStagedFiles(prev => [...prev, ...Array.from(e.target.files || [])])} />
                      </label>
                    </div>
                    <div className="input-actions-right">
                      <div className="model-selector-container">
                        <div
                          className="model-selector-small"
                          onClick={() => setShowModelDropdown(!showModelDropdown)}
                        >
                          {getModelDisplayDetails(selectedModels[0]).name} <ChevronDown size={12} />
                        </div>
                        <AnimatePresence>
                          {showModelDropdown && (
                            <motion.div
                              className="model-dropdown"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 10 }}
                            >
                              {availableModels.map(model => {
                                const details = getModelDisplayDetails(model);
                                return (
                                  <div
                                    key={model}
                                    className={`model-option ${selectedModels.includes(model) ? 'active' : ''}`}
                                    onClick={() => {
                                      setSelectedModels([model]);
                                      setShowModelDropdown(false);
                                    }}
                                  >
                                    <span className="model-option-name">{details.name}</span>
                                    <span className="model-option-desc">{details.useCase}</span>
                                  </div>
                                );
                              })}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                      <button
                        className="send-btn"
                        onClick={() => handleSend()}
                        disabled={loading || !input.trim()}
                      >
                        {loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'center', padding: '0.5rem', fontSize: '0.7rem', color: '#999' }}>
                CON AI is powered by advanced intelligence and can make mistakes. Please double-check responses.
              </div>
            </div>
          </>
        )}

        {activeView === 'projects' && (
          <div className="projects-view">
            <header className="projects-header">
              <h1>Projects</h1>
              <div className="projects-header-actions">
                <div className="sort-dropdown" style={{ position: 'relative' }}>
                  <span>Sort by</span>
                  <button onClick={() => setShowSortDropdown(!showSortDropdown)}>
                    {projectSortBy === 'activity' ? 'Activity' : 'Name'} <ChevronDown size={14} />
                  </button>
                  <AnimatePresence>
                    {showSortDropdown && (
                      <motion.div
                        className="model-dropdown"
                        style={{ top: '100%', right: 0, minWidth: '120px', zIndex: 200 }}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 5 }}
                      >
                        <div
                          className={`model-option ${projectSortBy === 'activity' ? 'active' : ''}`}
                          onClick={() => { setProjectSortBy('activity'); setShowSortDropdown(false); }}
                        >
                          Activity
                        </div>
                        <div
                          className={`model-option ${projectSortBy === 'name' ? 'active' : ''}`}
                          onClick={() => { setProjectSortBy('name'); setShowSortDropdown(false); }}
                        >
                          Name
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <button className="new-project-btn" onClick={createNewProject}>
                  New project
                </button>
              </div>
            </header>

            <div className="projects-search-bar">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="projects-grid">
              {getSortedProjects().map(project => (
                <div
                  key={project.id}
                  className="project-card"
                  onClick={() => selectProject(project)}
                >
                  <div className="project-card-header">
                    {editingProjectId === project.id ? (
                      <input
                        autoFocus
                        className="project-rename-input"
                        value={editProjectName}
                        onChange={(e) => setEditProjectName(e.target.value)}
                        onBlur={() => handleUpdateProject(project.id, { name: editProjectName })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateProject(project.id, { name: editProjectName });
                          if (e.key === 'Escape') setEditingProjectId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <div className="project-card-header-content">
                        <div className="project-card-title-group">
                          <h3>{project.name}</h3>
                          <span className="project-tag">Example project</span>
                        </div>
                        <div className="project-card-actions">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProjectId(project.id);
                              setEditProjectName(project.name);
                            }}
                            title="Rename project"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            className="delete-btn"
                            onClick={(e) => handleDeleteProject(e, project.id)}
                            title="Delete project"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <p className="project-description">
                    {project.description || "An example project that also doubles as a how-to guide for using CON AI. Chat with it to learn more about how to get the most out of chatting with CON AI!"}
                  </p>
                  <div className="project-card-footer">
                    <span>
                      {new Date((project as any).updated_at).toLocaleDateString() === new Date().toLocaleDateString()
                        ? 'Updated today'
                        : `Updated ${new Date((project as any).updated_at).toLocaleDateString()}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeView === 'project_detail' && currentProject && (
          <div className="project-detail-view">
            <header className="project-detail-header">
              <button className="back-btn" onClick={() => setActiveView('projects')}>
                <ArrowRight size={16} style={{ transform: 'rotate(180deg)' }} />
                <span>All projects</span>
              </button>

              <div className="project-detail-title-row">
                <div className="title-left">
                  {editingProjectId === currentProject.id ? (
                    <input
                      autoFocus
                      className="project-rename-input detail"
                      value={editProjectName}
                      onChange={(e) => setEditProjectName(e.target.value)}
                      onBlur={() => handleUpdateProject(currentProject.id, { name: editProjectName })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleUpdateProject(currentProject.id, { name: editProjectName });
                        if (e.key === 'Escape') setEditingProjectId(null);
                      }}
                    />
                  ) : (
                    <div className="project-detail-name-container">
                      <h1>{currentProject.name}</h1>
                      <button
                        className="edit-title-btn"
                        onClick={() => {
                          setEditingProjectId(currentProject.id);
                          setEditProjectName(currentProject.name);
                        }}
                      >
                        <Edit3 size={18} />
                      </button>
                    </div>
                  )}
                  <span className="project-tag">Example project</span>
                </div>
                <div className="title-right">
                  <button
                    className="delete-project-btn"
                    onClick={(e) => handleDeleteProject(e, currentProject.id)}
                  >
                    <Trash2 size={16} />
                    <span>Delete Project</span>
                  </button>
                </div>
              </div>

              {editingDescription ? (
                <textarea
                  autoFocus
                  className="project-description-input"
                  value={editProjectDescription}
                  onChange={(e) => setEditProjectDescription(e.target.value)}
                  onBlur={() => handleUpdateProject(currentProject.id, { description: editProjectDescription })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) handleUpdateProject(currentProject.id, { description: editProjectDescription });
                    if (e.key === 'Escape') setEditingDescription(false);
                  }}
                />
              ) : (
                <p
                  className="project-detail-description group cursor-pointer"
                  onClick={() => {
                    setEditingDescription(true);
                    setEditProjectDescription(currentProject.description || '');
                  }}
                >
                  {currentProject.description || "Click to add a description..."}
                  <Edit3 size={14} className="ml-2 opacity-0 group-hover:opacity-100 inline" />
                </p>
              )}
            </header>

            <div className={`project-detail-content ${isDragging ? 'dragging' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleFileDrop}>
              <div className="project-chat-section">
                <ChatScrollerNavigator messages={messages} isProject={true} />
                <div className="messages-area-project">
                  {messages.length === 0 ? (
                    <div className="project-empty-state">
                      <div className="empty-icon-circle"><Plus size={24} /></div>
                      <h3>Start a project conversation</h3>
                      <p>Ask questions about your project files or drop folders here to add context.</p>
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const conversationImages = currentConversation?.files?.filter((f: any) => 
                        f.file_type?.startsWith("image/") || 
                        f.filename?.endsWith(".png") || 
                        f.filename?.endsWith(".jpg") || 
                        f.filename?.endsWith(".jpeg") || 
                        f.filename?.endsWith(".webp")
                      ) || [];

                      return (
                        <div key={idx} id={`project-msg-${idx}`} className={`message ${msg.role} fade-in`}>
                          <div className="message-content">
                            {msg.role === 'user' ? (
                              <div>
                                <div>{msg.content}</div>
                                {idx === messages.findIndex(m => m.role === 'user') && conversationImages.length > 0 && (
                                  <div className="message-attachments">
                                    {conversationImages.map((img: any, i: number) => (
                                      <img 
                                        key={img.id || i} 
                                        src={`/api/files/download/${img.id}?x-user-id=${user.user_id}`} 
                                        alt={img.filename} 
                                        className="message-attachment-image" 
                                        onClick={() => setPreviewImage(`/api/files/download/${img.id}?x-user-id=${user.user_id}`)}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                 code({ node, inline, className, children, ...props }: any) {
                                   const match = /language-(\w+)/.exec(className || '');
                                   const { ref, ...highlighterProps } = props;
                                   return !inline && match ? (
                                     <div className="code-block-wrapper">
                                       <div className="code-header">
                                         <span>{match[1]}</span>
                                         <MessageCopyButton text={String(children).replace(/\n$/, '')} />
                                       </div>
                                       <SyntaxHighlighter
                                         {...highlighterProps}
                                         children={String(children).replace(/\n$/, '')}
                                         style={syntaxStyle}
                                         language={match[1]}
                                         PreTag="div"
                                       />
                                     </div>
                                   ) : (
                                     <code {...highlighterProps} className={className}>
                                       {children}
                                     </code>
                                   );
                                 },
                                hr: () => <hr className="editorial-hr" />,
                                table: ({ children }) => <div className="table-wrapper"><table>{children}</table></div>
                              }}
                            >
                              {preprocessMarkdown(msg.content)}
                            </ReactMarkdown>
                          )}
                        </div>
                        {msg.role === 'assistant' && (
                          <div className="message-actions">
                            <MessageCopyButton text={msg.content} />
                            <button onClick={() => {
                              const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
                              if (lastUserMsg) handleSend(lastUserMsg.content);
                            }} title="Retry"><RotateCcw size={16} /></button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                  {loading && thinkingStatus && (
                    <div className="message assistant thinking fade-in">
                      <div className="message-content">
                        <div className="thinking-indicator">
                          <Loader2 size={16} className="animate-spin" />
                          <span>{thinkingStatus}</span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="project-chat-input-wrapper">
                  {(stagedFiles.length > 0 || mentionedFileIds.length > 0) && (
                    <div className="staged-files-bar mb-2">
                      {stagedFiles.map((file, i) => {
                        const isImage = file.type.startsWith('image/');
                        return (
                          <div key={i} className="staged-file-chip">
                            {isImage ? (
                              <img 
                                src={URL.createObjectURL(file)} 
                                alt={file.name} 
                                style={{ width: '20px', height: '20px', objectFit: 'cover', borderRadius: '4px' }} 
                              />
                            ) : (
                              <FileText size={14} />
                            )}
                            <span>{file.name}</span>
                            <button onClick={() => setStagedFiles(stagedFiles.filter((_, idx) => idx !== i))}>
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                      {mentionedFileIds.map((id, i) => {
                        const file = currentProject.files?.find(f => f.id === id);
                        if (!file) return null;
                        return (
                          <div key={`mention-${i}`} className="staged-file-chip mentioned">
                            {file.is_directory ? <Folder size={14} /> : <FileText size={14} />}
                            <span>@{file.name}</span>
                            <button onClick={() => setMentionedFileIds(mentionedFileIds.filter(mid => mid !== id))}>
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="project-chat-input">
                    <textarea
                      placeholder="Type @ to mention files or folders..."
                      rows={1}
                      value={input}
                      onChange={handleTextareaChange}
                      onPaste={handlePaste}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      disabled={loading}
                    />

                    {mentionDropdown.visible && (
                      <div className="mention-dropdown">
                        {(currentProject.files || [])
                          .filter(f =>
                            f.name.toLowerCase().includes(mentionDropdown.query.toLowerCase()) ||
                            (f.path && f.path.toLowerCase().includes(mentionDropdown.query.toLowerCase()))
                          )
                          .slice(0, 8)
                          .map(file => (
                            <div
                              key={file.id}
                              className="mention-item"
                              onClick={() => {
                                const before = input.slice(0, mentionDropdown.index);
                                const after = input.slice(mentionDropdown.index + mentionDropdown.query.length + 1);
                                setInput(before + '@' + (file.path || file.name) + ' ' + after);
                                setMentionedFileIds(prev => Array.from(new Set([...prev, ...[file.id]])));
                                setMentionDropdown({ visible: false, query: '', index: -1 });
                              }}
                            >
                              {file.is_directory ? <Folder size={14} /> : <FileText size={14} />}
                              <div className="mention-item-info">
                                <span className="mention-name">{file.name}</span>
                                {file.path && file.path !== file.name && (
                                  <span className="mention-path">{file.path}</span>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                    <div className="input-footer">
                      <div className="upload-menu-wrapper" style={{ position: 'relative' }}>
                        <button
                          type="button"
                          className="action-btn"
                          onClick={() => setShowUploadMenu(v => !v)}
                          title="Upload file or folder"
                        >
                          <Plus size={18} />
                        </button>
                        {showUploadMenu && (
                          <div className="upload-menu-popup">
                            <label className="upload-menu-item">
                              <span>📄 Upload File</span>
                              <input
                                type="file"
                                multiple
                                style={{ display: 'none' }}
                                onChange={(e) => { handleFileUpload(e.target.files); setShowUploadMenu(false); }}
                              />
                            </label>
                            <label className="upload-menu-item">
                              <span>📁 Upload Folder</span>
                              <input
                                type="file"
                                multiple
                                // @ts-ignore
                                webkitdirectory=""
                                directory=""
                                style={{ display: 'none' }}
                                onChange={(e) => { handleFileUpload(e.target.files); setShowUploadMenu(false); }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                      <div className="input-footer-right">
                        <div className="model-selector-container">
                          <span
                            className="model-name"
                            onClick={() => setShowModelDropdown(!showModelDropdown)}
                          >
                            {getModelDisplayDetails(selectedModels[0]).name} <ChevronDown size={14} />
                          </span>
                          <AnimatePresence>
                            {showModelDropdown && (
                              <motion.div
                                className="model-dropdown bottom-full mb-2"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 10 }}
                              >
                                {availableModels.map(model => {
                                  const details = getModelDisplayDetails(model);
                                  return (
                                    <div
                                      key={model}
                                      className={`model-option ${selectedModels.includes(model) ? 'active' : ''}`}
                                      onClick={() => {
                                        setSelectedModels([model]);
                                        setShowModelDropdown(false);
                                      }}
                                    >
                                      <span className="model-option-name">{details.name}</span>
                                      <span className="model-option-desc">{details.useCase}</span>
                                    </div>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <button
                          className={`send-btn-project ${loading ? 'loading' : ''}`}
                          onClick={() => handleSend()}
                          disabled={loading || !input.trim()}
                        >
                          {loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <aside className={`project-sidebar ${projectSidebarExpanded ? '' : 'collapsed'}`}>
                <div className="project-files-section">
                  <div className="section-header flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <button
                        className="collapse-toggle-btn"
                        onClick={() => setProjectSidebarExpanded(!projectSidebarExpanded)}
                      >
                        {projectSidebarExpanded ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                      </button>
                      {projectSidebarExpanded && <h3>Files</h3>}
                    </div>
                    {projectSidebarExpanded && (
                      <div className="upload-menu-wrapper" style={{ position: 'relative' }}>
                        <button
                          type="button"
                          className="text-xs cursor-pointer text-muted hover:text-main"
                          style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                          onClick={() => setShowSidebarUploadMenu(v => !v)}
                          title="Upload file or folder"
                        >
                          <Plus size={14} />
                        </button>
                        {showSidebarUploadMenu && (
                          <div className="upload-menu-popup" style={{ right: 0, left: 'auto' }}>
                            <label className="upload-menu-item">
                              <span>📄 Upload File</span>
                              <input
                                type="file"
                                multiple
                                style={{ display: 'none' }}
                                onChange={(e) => { handleFileUpload(e.target.files); setShowSidebarUploadMenu(false); }}
                              />
                            </label>
                            <label className="upload-menu-item">
                              <span>📁 Upload Folder</span>
                              <input
                                type="file"
                                multiple
                                // @ts-ignore
                                webkitdirectory=""
                                directory=""
                                style={{ display: 'none' }}
                                onChange={(e) => { handleFileUpload(e.target.files); setShowSidebarUploadMenu(false); }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {projectSidebarExpanded && (
                    <div className="file-tree-container">
                      {currentProject.files && currentProject.files.length > 0 ? (
                        buildFileTree(currentProject.files).map(node => (
                          <FileTree
                            key={node.id}
                            node={node}
                            level={0}
                            onMention={() => { }}
                            onDelete={handleDeleteFile}
                            onAdd={() => { }}
                          />
                        ))
                      ) : (
                        <div className="empty-files">No files uploaded yet</div>
                      )}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {activeView === 'admin' && <AdminPanel user={user} />}
        {activeView === 'docgen' && <DocGenWorkspace user={user} availableModels={availableModels} />}
      </main>
      <AnimatePresence>
        {showSearch && (
          <div className="search-overlay" onClick={() => setShowSearch(false)}>
            <motion.div
              className="search-modal"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="search-input-wrapper">
                <Search size={20} className="search-icon" />
                <input
                  autoFocus
                  type="text"
                  placeholder="Search chats..."
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                />
              </div>
              <div className="search-results">
                {conversations.filter(c => c.title.toLowerCase().includes(chatSearchQuery.toLowerCase())).length > 0 ? (
                  conversations
                    .filter(c => c.title.toLowerCase().includes(chatSearchQuery.toLowerCase()))
                    .map(c => (
                      <div
                        key={c.id}
                        className="search-result-item"
                        onClick={() => {
                          selectConversation(c);
                          if (c.project_id) {
                            const project = projects.find(p => p.id === c.project_id);
                            if (project) {
                              setCurrentProject(project);
                              setActiveView('project_detail');
                            }
                          } else {
                            setActiveView('chat');
                          }
                          setShowSearch(false);
                          setChatSearchQuery('');
                        }}
                      >
                        <MessageSquare size={16} />
                        <div className="result-info">
                          <span className="result-title">{c.title}</span>
                          <span className="result-meta">
                            {c.project_id ? `Project: ${projects.find(p => p.id === c.project_id)?.name}` : 'Global Chat'}
                          </span>
                        </div>
                      </div>
                    ))
                ) : (
                  <div className="no-results">No chats found for "{chatSearchQuery}"</div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewImage && (
          <div className="image-preview-modal" onClick={() => setPreviewImage(null)}>
            <motion.div 
              className="image-preview-modal-content" 
              onClick={e => e.stopPropagation()}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
            >
              <img src={previewImage} alt="Preview" />
              <button className="close-btn" onClick={() => setPreviewImage(null)}>
                <X size={20} />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
