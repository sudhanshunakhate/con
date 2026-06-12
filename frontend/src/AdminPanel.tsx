import React, { useState, useEffect } from 'react';
import { Shield, Activity, Users, Database, ChevronDown, ChevronUp, Search, UserCheck } from 'lucide-react';
import './index.css';

interface AdminPanelProps {
  user: any;
}

const AdminPanel: React.FC<AdminPanelProps> = ({ user: initialUser }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'logs'>('overview');
  const [systemStats, setSystemStats] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [logsList, setLogsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(initialUser);
  
  // Interactive search & filter state
  const [userSearch, setUserSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logModelFilter, setLogModelFilter] = useState('ALL');
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  
  // User chats & projects inspect state
  const [selectedInspectUser, setSelectedInspectUser] = useState<any | null>(null);
  const [inspectTab, setInspectTab] = useState<'chats' | 'projects'>('chats');
  const [inspectChats, setInspectChats] = useState<any[]>([]);
  const [inspectProjects, setInspectProjects] = useState<any[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  
  // Conversation messages state
  const [selectedInspectConvId, setSelectedInspectConvId] = useState<string | null>(null);
  const [inspectMessages, setInspectMessages] = useState<any[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  
  // Project inline chat inspection
  const [expandedProjectChatId, setExpandedProjectChatId] = useState<string | null>(null);
  const [projectChatMessages, setProjectChatMessages] = useState<any[]>([]);
  const [projectChatMessagesLoading, setProjectChatMessagesLoading] = useState(false);
  const [selectedInspectProjectId, setSelectedInspectProjectId] = useState<string | null>(null);
  
  // Feedback toasts
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      const savedUser = localStorage.getItem('user');
      if (savedUser) {
        setUser(JSON.parse(savedUser));
      }
    }
  }, [initialUser]);

  useEffect(() => {
    if (!user) return;
    
    // Initial fetch
    fetchData();

    // Set up polling for system overview stats every 3 seconds
    let intervalId: any = null;
    if (activeTab === 'overview') {
      intervalId = setInterval(async () => {
        try {
          const headers = { 'x-user-id': user?.user_id || '' };
          const res = await fetch('/api/admin/system', { headers });
          if (res.ok) {
            setSystemStats(await res.json());
          }
        } catch (error) {
          console.error("Realtime poll error", error);
        }
      }, 3000);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [activeTab, user]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers = { 'x-user-id': user?.user_id || '' };
      if (activeTab === 'overview') {
        const res = await fetch('/api/admin/system', { headers });
        if (res.ok) setSystemStats(await res.json());
      } else if (activeTab === 'users') {
        const res = await fetch('/api/admin/users', { headers });
        if (res.ok) setUsersList(await res.json());
      } else if (activeTab === 'logs') {
        const res = await fetch('/api/admin/logs', { headers });
        if (res.ok) setLogsList(await res.json());
      }
    } catch (error) {
      console.error("Admin fetch error", error);
    }
    setLoading(false);
  };

  // Helper for Indian numbering formatting
  const formatIndianTokens = (tokens: number) => {
    if (typeof tokens !== 'number' || isNaN(tokens)) return { value: '0', label: 'Tokens' };
    if (tokens < 1000) {
      return { value: tokens.toString(), label: 'Tokens' };
    } else if (tokens < 100000) {
      const val = (tokens / 1000).toFixed(2);
      return { value: `${val} K`, label: 'Thousand Tokens' };
    } else if (tokens < 10000000) {
      const val = (tokens / 100000).toFixed(2);
      return { value: `${val} L`, label: 'Lakh Tokens' };
    } else {
      const val = (tokens / 10000000).toFixed(2);
      return { value: `${val} Cr`, label: 'Crore Tokens' };
    }
  };

  // Trigger inspect details for target user
  const handleInspectUser = async (u: any) => {
    setSelectedInspectUser(u);
    setInspectTab('chats');
    setSelectedInspectConvId(null);
    setSelectedInspectProjectId(null);
    setInspectChats([]);
    setInspectProjects([]);
    setInspectLoading(true);
    
    try {
      const headers = { 'x-user-id': user?.user_id || '' };
      
      // 1. Fetch user's chats
      const chatsRes = await fetch(`/api/admin/users/${u.user_id}/conversations`, { headers });
      if (chatsRes.ok) {
        const chatsData = await chatsRes.json();
        setInspectChats(chatsData);
      }
      
      // 2. Fetch user's projects
      const projectsRes = await fetch(`/api/admin/users/${u.user_id}/projects`, { headers });
      if (projectsRes.ok) {
        const projectsData = await projectsRes.json();
        setInspectProjects(projectsData);
        if (projectsData && projectsData.length > 0) {
          setSelectedInspectProjectId(projectsData[0].id);
        }
      }
      
    } catch (error) {
      console.error("Error fetching inspect details", error);
      triggerToast('Error fetching user chats/projects.');
    } finally {
      setInspectLoading(false);
    }
  };

  // Trigger fetching messages of a specific target conversation
  const handleFetchMessages = async (convId: string) => {
    setSelectedInspectConvId(convId);
    setMessagesLoading(true);
    setInspectMessages([]);
    
    try {
      const headers = { 'x-user-id': user?.user_id || '' };
      const res = await fetch(`/api/admin/conversations/${convId}/messages`, { headers });
      if (res.ok) {
        const msgData = await res.json();
        setInspectMessages(msgData);
      } else {
        triggerToast('Failed to fetch conversation messages.');
      }
    } catch (error) {
      console.error("Error fetching messages", error);
      triggerToast('Server error fetching messages.');
    } finally {
      setMessagesLoading(false);
    }
  };

  // Trigger fetching inline project conversation messages
  const handleToggleProjectChat = async (convId: string) => {
    if (expandedProjectChatId === convId) {
      setExpandedProjectChatId(null);
      setProjectChatMessages([]);
      return;
    }
    
    setExpandedProjectChatId(convId);
    setProjectChatMessagesLoading(true);
    setProjectChatMessages([]);
    
    try {
      const headers = { 'x-user-id': user?.user_id || '' };
      const res = await fetch(`/api/admin/conversations/${convId}/messages`, { headers });
      if (res.ok) {
        const msgData = await res.json();
        setProjectChatMessages(msgData);
      } else {
        triggerToast('Failed to fetch project chat messages.');
      }
    } catch (error) {
      console.error("Error fetching project chat messages", error);
      triggerToast('Server error fetching chat messages.');
    } finally {
      setProjectChatMessagesLoading(false);
    }
  };

  // Helper to show inline notifications
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Securely decode base64 hashes from DB
  const safeDecodeBase64 = (str: string) => {
    if (!str) return '';
    try {
      return atob(str);
    } catch (e) {
      return str;
    }
  };

  // Get User Initials for Avatars
  const getInitials = (name: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name[0].toUpperCase();
  };

  // API Call to Update User Role & Suspend
  const handleUpdateRole = async (targetUserId: string, targetUsername: string, newRole: string) => {
    try {
      const headers = { 
        'x-user-id': user?.user_id || '',
        'Content-Type': 'application/json'
      };
      const res = await fetch(`/api/admin/users/${targetUserId}/role`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ role: newRole })
      });
      
      if (res.ok) {
        triggerToast(`Success: Role for ${targetUsername} shifted to ${newRole.toUpperCase()}!`);
        // Refresh users list locally
        setUsersList(prev => prev.map(u => u.user_id === targetUserId ? { ...u, role: newRole } : u));
      } else {
        triggerToast('Failed to update role. Please check admin authorization.');
      }
    } catch (error) {
      console.error("Update role error", error);
      triggerToast('Server error updating role.');
    }
  };

  // Render Custom CSS styles locally inside react
  const localStyles = `
    .admin-container-premium {
      background-color: #f7f3ef;
      font-family: 'Inter', sans-serif;
      color: #1e1a17;
      min-height: 100vh;
      width: 100%;
      padding: 2rem 2.5rem;
      box-sizing: border-box;
      overflow-y: auto;
    }
    
    .brand-title-premium {
      font-family: 'Outfit', sans-serif;
      font-weight: 700;
      color: #1e1a17;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-size: 1.6rem;
    }
    
    /* Elegant 3D Floating Shadow Card */
    .premium-3d-card {
      background: #ffffff;
      border-radius: 12px;
      padding: 1rem 1.25rem;
      box-shadow: 0 10px 25px rgba(30, 26, 23, 0.04), 0 4px 10px rgba(30, 26, 23, 0.02);
      transition: all 0.3s cubic-bezier(0.165, 0.84, 0.44, 1);
      border: none !important;
      position: relative;
      overflow: hidden;
      transform: translateY(0);
    }
    
    .premium-3d-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 16px 35px rgba(109, 91, 142, 0.12), 0 8px 18px rgba(109, 91, 142, 0.06);
    }
    
    /* Top Purple Accent line in place of solid borders */
    .premium-3d-card::before {
      content: "";
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: linear-gradient(90deg, #6d5b8e 0%, #bcaaa4 100%);
      opacity: 0.85;
    }
    
    .compact-metric-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.25rem;
    }
    
    .compact-metric-title {
      font-size: 0.7rem;
      font-weight: 600;
      color: #8c7e72;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    
    .compact-metric-value {
      font-size: 1.45rem;
      font-weight: 700;
      color: #1e1a17;
      margin: 0.25rem 0;
      line-height: 1.2;
    }
    
    .compact-metric-subtitle {
      font-size: 0.72rem;
      color: #8c7e72;
    }
    
    /* Interactive segmented controller */
    .pill-tabs-container {
      display: flex;
      background-color: #ece6df;
      padding: 0.25rem;
      border-radius: 9999px;
      gap: 0.2rem;
      border: 1px solid #dcd3c9;
    }
    
    .pill-tab-item {
      border-radius: 9999px;
      padding: 0.5rem 1.1rem;
      font-family: 'Inter', sans-serif;
      font-size: 0.8rem;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 0.4rem;
      border: none;
      background: transparent;
      color: #8c7e72;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    }
    
    .pill-tab-item.active {
      background-color: #ffffff;
      color: #1e1a17;
      box-shadow: 0 4px 10px rgba(0, 0, 0, 0.05);
    }
    
    /* Search box styling */
    .search-bar-premium {
      background-color: #ffffff;
      border: 1px solid #dcd3c9;
      border-radius: 9999px;
      padding: 0.45rem 1rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
      max-width: 320px;
      width: 100%;
    }
    
    .search-bar-premium input {
      border: none;
      outline: none;
      font-size: 0.82rem;
      color: #1e1a17;
      width: 100%;
      background: transparent;
    }
    
    /* Badge styling */
    .pill-badge {
      font-size: 0.65rem;
      font-weight: 700;
      padding: 0.15rem 0.5rem;
      border-radius: 9999px;
      text-transform: uppercase;
    }
    
    .pill-badge.success { background-color: #e2f0d9; color: #385723; }
    .pill-badge.warning { background-color: #fff2cc; color: #7f6000; }
    .pill-badge.danger { background-color: #fce4d6; color: #c65911; }
    .pill-badge.info { background-color: #e8f0fe; color: #1a73e8; }
    .pill-badge.purple { background-color: #f3e8ff; color: #6d5b8e; }
    
    /* Custom Dropdown switch */
    .premium-role-select {
      background-color: #ffffff;
      border: 1px solid #dcd3c9;
      border-radius: 6px;
      padding: 0.2rem 0.40rem;
      font-size: 0.72rem;
      font-weight: 600;
      color: #1e1a17;
      outline: none;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .premium-role-select:focus {
      border-color: #6d5b8e;
    }
    
    /* Inline action buttons */
    .suspend-btn-premium {
      background-color: #fce4d6;
      color: #c65911;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 0.2rem 0.6rem;
      border-radius: 6px;
      border: none;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .suspend-btn-premium:hover {
      background-color: #f7d2be;
      transform: translateY(-1px);
    }
    
    .inspect-btn-premium {
      margin-top: 0.65rem;
      width: 100%;
      background-color: #ece6df;
      color: #1e1a17;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 0.35rem 0.5rem;
      border: 1px solid #dcd3c9;
      border-radius: 6px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.3rem;
      transition: all 0.25s cubic-bezier(0.165, 0.84, 0.44, 1);
    }
    
    .inspect-btn-premium:hover {
      background-color: #e2dbd5 !important;
      border-color: #6d5b8e !important;
      color: #6d5b8e !important;
      transform: translateY(-1px);
    }
    
    /* Loader spin */
    @keyframes spin-loader {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    
    .loader-spin-anim {
      animation: spin-loader 1.5s linear infinite;
    }
    
    /* Dynamic Toast Notification */
    .feedback-toast-premium {
      position: fixed;
      bottom: 2rem;
      right: 2rem;
      background-color: #1e1a17;
      color: #ffffff;
      padding: 0.75rem 1.25rem;
      border-radius: 8px;
      font-size: 0.82rem;
      font-weight: 500;
      box-shadow: 0 10px 30px rgba(0,0,0,0.15);
      z-index: 9999;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      border-left: 4px solid #6d5b8e;
      animation: fadeIn 0.3s cubic-bezier(0.165, 0.84, 0.44, 1) forwards;
    }
    
    /* Expandable Log Accordion content */
    .chat-log-plaintext-box {
      background-color: #fbf9f6;
      border-radius: 8px;
      padding: 0.75rem 1rem;
      font-size: 0.82rem;
      color: #1e1a17;
      line-height: 1.5;
      margin-top: 0.25rem;
      margin-bottom: 0.75rem;
      border-left: 3px solid #6d5b8e;
      white-space: pre-wrap;
    }
  `;

  return (
    <div className="admin-container-premium">
      <style>{localStyles}</style>
      
      {/* Toast popup */}
      {toastMessage && (
        <div className="feedback-toast-premium">
          <UserCheck size={16} color="#6d5b8e" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Panel */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 className="brand-title-premium" style={{ margin: 0 }}>
            <Shield size={30} color="#6d5b8e" />
            Administrative Command Panel
          </h2>
          <p style={{ fontSize: '0.8rem', color: '#8c7e72', marginTop: '0.2rem', margin: 0 }}>
            Orchestrate system roles, verify security logs, and monitor GPU hardware telemetry (Linen & Smoke layout).
          </p>
        </div>

        {/* Dynamic segmented controllers */}
        <div className="pill-tabs-container">
          <button 
            className={`pill-tab-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <Activity size={15} />
            <span>Overview</span>
          </button>
          <button 
            className={`pill-tab-item ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <Users size={15} />
            <span>Users & Access</span>
          </button>
          <button 
            className={`pill-tab-item ${activeTab === 'logs' ? 'active' : ''}`}
            onClick={() => setActiveTab('logs')}
          >
            <Database size={15} />
            <span>Security Audits</span>
          </button>
        </div>
      </div>

      {/* Workspace Panel */}
      <div style={{ width: '100%' }}>
        {loading && activeTab !== 'overview' ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '300px', gap: '0.75rem' }}>
            <Shield className="loader-spin-anim" size={36} color="#6d5b8e" />
            <p style={{ fontSize: '0.85rem', color: '#6d5b8e', fontWeight: 600 }}>Syncing ledger data...</p>
          </div>
        ) : (
          <div className="fade-in">
            
            {/* ================= 📊 TAB: OVERVIEW ================= */}
            {activeTab === 'overview' && systemStats && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                
                {/* 4-Column Grid of 3D Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
                  
                  {/* GPU Widget Card */}
                  <div className="premium-3d-card">
                    <div className="compact-metric-header">
                      <span className="compact-metric-title">GPU Core Load</span>
                      <span className={`pill-badge ${systemStats.gpu_utilization > 75 ? 'danger' : 'success'}`}>
                        {systemStats.gpu_utilization > 0 ? 'ACTIVE' : 'STANDBY'}
                      </span>
                    </div>
                    <div className="compact-metric-value">{systemStats.gpu_utilization}%</div>
                    <div style={{ height: '4px', backgroundColor: '#ece6df', borderRadius: '2px', overflow: 'hidden', margin: '0.4rem 0' }}>
                      <div style={{ height: '100%', width: `${systemStats.gpu_utilization}%`, backgroundColor: '#6d5b8e', transition: 'width 0.4s' }} />
                    </div>
                    <div className="compact-metric-subtitle">Dedicated: NVIDIA RTX 5080</div>
                  </div>

                  {/* VRAM Footprint Card */}
                  <div className="premium-3d-card">
                    <div className="compact-metric-header">
                      <span className="compact-metric-title">VRAM Footprint</span>
                      <span className="pill-badge info">
                        {roundPct((systemStats.vram_used / systemStats.vram_total) * 100)}%
                      </span>
                    </div>
                    <div className="compact-metric-value">{systemStats.vram_used} GB</div>
                    <div className="compact-metric-subtitle">VRAM Cap: {systemStats.vram_total} GB Max</div>
                  </div>

                  {/* Active GPU Models Card */}
                  <div className="premium-3d-card">
                    <div className="compact-metric-header">
                      <span className="compact-metric-title">Model Cluster</span>
                      <span className="pill-badge purple">LOADED</span>
                    </div>
                    <div className="compact-metric-value" style={{ fontSize: '1.05rem', margin: '0.45rem 0', fontWeight: 700, color: '#6d5b8e', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {systemStats.active_models && systemStats.active_models[0] ? systemStats.active_models[0] : 'No Models'}
                    </div>
                    <div className="compact-metric-subtitle">
                      {systemStats.active_models && systemStats.active_models.length > 1 ? `+ ${systemStats.active_models.length - 1} Standby instances` : 'Inference pipeline idle'}
                    </div>
                  </div>

                  {/* Daily Tokens Card */}
                  {(() => {
                    const formatted = formatIndianTokens(systemStats.today_tokens);
                    return (
                      <div className="premium-3d-card" title={`${systemStats.today_tokens.toLocaleString('en-IN')} absolute tokens audited in real-time`}>
                        <div className="compact-metric-header">
                          <span className="compact-metric-title">Audited Token Volume</span>
                          <span className="pill-badge info">AUDITED</span>
                        </div>
                        <div className="compact-metric-value">
                          {formatted.value}
                          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#8c7e72', marginLeft: '0.3rem' }}>
                            ({formatted.label})
                          </span>
                        </div>
                        <div className="compact-metric-subtitle">Aggregated today across all chats</div>
                      </div>
                    );
                  })()}

                </div>

                {/* Model Usage Ledger */}
                {systemStats.model_stats && systemStats.model_stats.length > 0 && (
                  <div className="premium-3d-card" style={{ padding: '1.25rem 1.5rem' }}>
                    <div style={{ borderBottom: '1px solid #f0eae1', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                      <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#1e1a17', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Database size={16} color="#6d5b8e" />
                        Model Ingress Frequency & Accuracy Ledger
                      </h4>
                      <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.7rem', color: '#8c7e72' }}>
                        Real-time RAG accuracy and transaction percentages parsed from local SQLite logs.
                      </p>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
                      
                      {/* Frequency Bars */}
                      <div>
                        <h5 style={{ margin: '0 0 0.75rem 0', fontSize: '0.75rem', color: '#8c7e72', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Ingress Allocation
                        </h5>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                          {systemStats.model_stats.map((stat: any) => (
                            <div key={stat.name} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 600 }}>
                                <span style={{ color: '#1e1a17' }}>{stat.name}</span>
                                <span style={{ color: '#8c7e72' }}>{stat.count} calls ({stat.percentage}%)</span>
                              </div>
                              <div style={{ height: '5px', backgroundColor: '#ece6df', borderRadius: '3px', overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${stat.percentage}%`, backgroundColor: '#6d5b8e' }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Coherence Accuracies */}
                      <div>
                        <h5 style={{ margin: '0 0 0.75rem 0', fontSize: '0.75rem', color: '#8c7e72', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Precision Accuracy Ledger
                        </h5>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {systemStats.model_stats.map((stat: any) => (
                            <div key={stat.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', backgroundColor: '#fbf9f6', border: '1px solid #ece6df', borderRadius: '6px' }}>
                              <div>
                                <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#1e1a17' }}>{stat.name}</span>
                                <span style={{ fontSize: '0.65rem', color: '#8c7e72' }}>RAG Integrity Rating</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span className={`pill-badge ${stat.accuracy > 90 ? 'success' : 'info'}`}>
                                  {stat.accuracy}%
                                </span>
                                <span style={{ fontSize: '0.65rem', color: '#8c7e72', fontWeight: 600 }}>
                                  {stat.accuracy >= 90 ? 'Highly Coherent' : 'Standard'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= 👥 TAB: USERS & ROLES ================= */}
            {activeTab === 'users' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* Search Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Registered Security Accounts</h3>
                  
                  <div className="search-bar-premium">
                    <Search size={14} color="#8c7e72" />
                    <input 
                      type="text" 
                      placeholder="Filter accounts by name/email..." 
                      value={userSearch} 
                      onChange={e => setUserSearch(e.target.value)} 
                    />
                  </div>
                </div>

                {/* Grid of User Cards (NO tables, 3D shadow style, reduced size) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem' }}>
                  {usersList
                    .filter(u => u.username.toLowerCase().includes(userSearch.toLowerCase()) || u.email.toLowerCase().includes(userSearch.toLowerCase()))
                    .map((u: any) => {
                      const initials = getInitials(u.username);
                      const isTargetAdmin = u.role === 'admin';
                      const badgeType = isTargetAdmin ? 'purple' : (u.role === 'guest' ? 'danger' : 'info');
                      const formattedTime = new Date(u.login_time).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      });

                      return (
                        <div className="premium-3d-card" key={u.user_id} style={{ minHeight: '160px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                          <div>
                            {/* Card Header with Avatar */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.6rem' }}>
                              <div className="user-avatar-circle">{initials}</div>
                              <div style={{ flex: 1, overflow: 'hidden' }}>
                                <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: '#1e1a17', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {u.username}
                                </h4>
                                <p style={{ margin: 0, fontSize: '0.7rem', color: '#8c7e72', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {u.email}
                                </p>
                              </div>
                              <span className={`pill-badge ${badgeType}`}>{u.role}</span>
                            </div>

                            {/* Subtitle Telemetry */}
                            <div style={{ fontSize: '0.68rem', color: '#8c7e72', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f0eae1', paddingTop: '0.5rem', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.2rem' }}>
                              <span>IP: <b>{u.ip_address || 'N/A'}</b></span>
                              <span>Tokens: <b style={{ color: '#6d5b8e' }}>{u.tokens_used !== undefined ? u.tokens_used.toLocaleString() : '0'}</b></span>
                              <span>Active: <b>{formattedTime}</b></span>
                            </div>
                          </div>

                          <div>
                            {/* Quick Interactive Actions */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                <span style={{ fontSize: '0.65rem', fontWeight: 600, color: '#8c7e72' }}>Role:</span>
                                <select 
                                  className="premium-role-select"
                                  value={u.role}
                                  onChange={e => handleUpdateRole(u.user_id, u.username, e.target.value)}
                                >
                                  <option value="admin">Admin</option>
                                  <option value="power_user">Power User</option>
                                  <option value="user">User</option>
                                  <option value="guest">Guest</option>
                                </select>
                              </div>

                              {u.role !== 'guest' ? (
                                <button 
                                  className="suspend-btn-premium"
                                  onClick={() => handleUpdateRole(u.user_id, u.username, 'guest')}
                                >
                                  Suspend Access
                                </button>
                              ) : (
                                <button 
                                  className="suspend-btn-premium" 
                                  style={{ backgroundColor: '#e2f0d9', color: '#385723' }}
                                  onClick={() => handleUpdateRole(u.user_id, u.username, 'user')}
                                >
                                  Activate
                                </button>
                              )}
                            </div>

                            {/* View Chats & Projects Trigger */}
                            <button 
                              className="inspect-btn-premium"
                              onClick={() => handleInspectUser(u)}
                            >
                              <Database size={12} color="#6d5b8e" style={{ marginRight: '2px' }} />
                              View Chats & Projects
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* ================= 📝 TAB: SECURITY AUDITS ================= */}
            {activeTab === 'logs' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* Filters */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Security Ingress Ledger</h3>
                    <select 
                      className="premium-role-select" 
                      style={{ fontSize: '0.75rem', padding: '0.3rem 0.5rem' }}
                      value={logModelFilter}
                      onChange={e => setLogModelFilter(e.target.value)}
                    >
                      <option value="ALL">All Inference Models</option>
                      {Array.from(new Set(logsList.map(l => l.model))).map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="search-bar-premium">
                    <Search size={14} color="#8c7e72" />
                    <input 
                      type="text" 
                      placeholder="Search query plain-text..." 
                      value={logSearch} 
                      onChange={e => setLogSearch(e.target.value)} 
                    />
                  </div>
                </div>

                {/* Expandable Transaction Audit Cards */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {logsList
                    .filter(log => {
                      const decodedQ = safeDecodeBase64(log.query).toLowerCase();
                      const decodedR = safeDecodeBase64(log.response).toLowerCase();
                      const matchesSearch = decodedQ.includes(logSearch.toLowerCase()) || decodedR.includes(logSearch.toLowerCase());
                      const matchesModel = logModelFilter === 'ALL' || log.model === logModelFilter;
                      return matchesSearch && matchesModel;
                    })
                    .map((log: any) => {
                      const isExpanded = expandedLogId === log.id;
                      const formattedTime = new Date(log.created_at).toLocaleString();
                      const plainQuery = safeDecodeBase64(log.query);
                      const plainResponse = safeDecodeBase64(log.response);

                      return (
                        <div className="premium-3d-card" key={log.id} style={{ padding: '0.85rem 1.2rem', cursor: 'pointer' }} onClick={() => setExpandedLogId(isExpanded ? null : log.id)}>
                          
                          {/* Accordion Bar */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#6d5b8e', letterSpacing: '0.02em' }}>
                                SEC-{log.id}
                              </span>
                              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e1a17' }}>
                                User: {log.username}
                              </span>
                              <span className="pill-badge purple" style={{ fontSize: '0.6rem' }}>
                                {log.model}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.72rem', color: '#8c7e72' }}>
                              <span>{formattedTime}</span>
                              {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </div>
                          </div>

                          {/* Decoded Plaintext Details */}
                          {isExpanded && (
                            <div className="fade-in" style={{ marginTop: '0.75rem', borderTop: '1px solid #f0eae1', paddingTop: '0.75rem' }} onClick={e => e.stopPropagation()}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e1a17', margin: '0.2rem 0' }}>Decoded Ingress Query:</div>
                              <div className="chat-log-plaintext-box">{plainQuery || '*(Empty Prompt)*'}</div>
                              
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e1a17', margin: '0.2rem 0' }}>Decoded LLM Response:</div>
                              <div className="chat-log-plaintext-box" style={{ borderLeftColor: '#bcaaa4' }}>{plainResponse || '*(Empty Response)*'}</div>
                              
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: '#8c7e72', marginTop: '0.5rem' }}>
                                <span>Session reference: CONV-{log.conversation_id}</span>
                                <span>Encoding: Plain-text auto-decoded client-side</span>
                              </div>
                            </div>
                          )}

                        </div>
                      );
                    })}
                </div>

              </div>
            )}

          </div>
        )}
      </div>

      {/* ================= 🔍 MODAL: USER CHATS & PROJECTS INSPECTOR ================= */}
      {selectedInspectUser && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(30, 26, 23, 0.4)',
          backdropFilter: 'blur(5px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          boxSizing: 'border-box'
        }}
        onClick={() => setSelectedInspectUser(null)}
        >
          {/* Modal Container Card */}
          <div style={{
            width: '100%',
            maxWidth: '1150px',
            height: '85vh',
            background: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 25px 60px rgba(30, 26, 23, 0.15)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            position: 'relative'
          }}
          onClick={e => e.stopPropagation()}
          >
            {/* Modal Top gradient line */}
            <div style={{
              height: '4px',
              background: 'linear-gradient(90deg, #6d5b8e 0%, #bcaaa4 100%)',
              width: '100%'
            }} />

            {/* Modal Header */}
            <div style={{
              padding: '1.2rem 1.5rem',
              borderBottom: '1px solid #f0eae1',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontFamily: 'Outfit, sans-serif', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Shield size={20} color="#6d5b8e" />
                  Account Inspector: {selectedInspectUser.username}
                </h3>
                <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.72rem', color: '#8c7e72' }}>
                  {selectedInspectUser.email} &bull; Role Badge: <b style={{ color: '#6d5b8e' }}>{selectedInspectUser.role.toUpperCase()}</b>
                </p>
              </div>

              {/* Close Cross icon */}
              <button 
                onClick={() => setSelectedInspectUser(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1.5rem',
                  lineHeight: '1',
                  color: '#8c7e72',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  transition: 'color 0.2s'
                }}
              >
                &times;
              </button>
            </div>

            {/* Modal Navigation Sub-Tabs */}
            <div style={{
              display: 'flex',
              backgroundColor: '#fbf9f6',
              padding: '0.25rem 1.5rem 0',
              borderBottom: '1px solid #f0eae1',
              gap: '1rem'
            }}>
              <button 
                onClick={() => setInspectTab('chats')}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  padding: '0.6rem 0.5rem',
                  cursor: 'pointer',
                  color: inspectTab === 'chats' ? '#6d5b8e' : '#8c7e72',
                  borderBottom: inspectTab === 'chats' ? '2.5px solid #6d5b8e' : '2.5px solid transparent',
                  transition: 'all 0.2s'
                }}
              >
                Conversations ({inspectChats.length})
              </button>
              <button 
                onClick={() => setInspectTab('projects')}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  padding: '0.6rem 0.5rem',
                  cursor: 'pointer',
                  color: inspectTab === 'projects' ? '#6d5b8e' : '#8c7e72',
                  borderBottom: inspectTab === 'projects' ? '2.5px solid #6d5b8e' : '2.5px solid transparent',
                  transition: 'all 0.2s'
                }}
              >
                Projects & Files ({inspectProjects.length})
              </button>
            </div>

            {/* Modal Body Container */}
            <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
              {inspectLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', gap: '0.6rem' }}>
                  <Shield className="loader-spin-anim" size={28} color="#6d5b8e" />
                  <span style={{ fontSize: '0.75rem', color: '#6d5b8e', fontWeight: 600 }}>Syncing security archives...</span>
                </div>
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex' }}>
                  
                  {/* ================= INSPECT SUB-TAB: CHATS ================= */}
                  {inspectTab === 'chats' && (
                    <div style={{ width: '100%', height: '100%', display: 'flex' }}>
                      
                      {/* Left Sidebar: Conversations list */}
                      <div style={{ width: '38%', borderRight: '1px solid #f0eae1', overflowY: 'auto', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', boxSizing: 'border-box' }}>
                        <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#8c7e72', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0.2rem 0.25rem' }}>Select Conversation</span>
                        {inspectChats.length === 0 ? (
                          <div style={{ padding: '2rem 1rem', textAlign: 'center', fontSize: '0.72rem', color: '#8c7e72' }}>No chat transcripts found.</div>
                        ) : (
                          inspectChats.map(c => (
                            <div 
                              key={c.id}
                              onClick={() => handleFetchMessages(c.id)}
                              style={{
                                padding: '0.6rem 0.75rem',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                transition: 'all 0.2s cubic-bezier(0.165, 0.84, 0.44, 1)',
                                backgroundColor: selectedInspectConvId === c.id ? '#ece6df' : '#ffffff',
                                border: '1px solid',
                                borderColor: selectedInspectConvId === c.id ? '#6d5b8e' : '#f0eae1',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.25rem',
                                boxShadow: selectedInspectConvId === c.id ? '0 4px 10px rgba(0,0,0,0.02)' : 'none'
                              }}
                            >
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e1a17', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {c.title || 'Untitled Session'}
                              </span>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: '#8c7e72' }}>
                                <span>{c.selected_model ? c.selected_model.split(':')[0] : 'default'}</span>
                                <span style={{ fontWeight: 600 }}>{c.message_count} messages</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Right Pane: Message dialogue */}
                      <div style={{ width: '62%', overflowY: 'auto', padding: '1.25rem', backgroundColor: '#fbf9f6', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
                        {selectedInspectConvId ? (
                          messagesLoading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.5rem' }}>
                              <Shield className="loader-spin-anim" size={24} color="#6d5b8e" />
                              <span style={{ fontSize: '0.72rem', color: '#8c7e72' }}>Streaming dialogue transcript...</span>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                              {inspectMessages.map(m => {
                                const isUser = m.role === 'user';
                                return (
                                  <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
                                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#8c7e72', marginBottom: '0.2rem', alignSelf: isUser ? 'flex-end' : 'flex-start' }}>
                                      {isUser ? 'USER' : `ASSISTANT (${m.model_used ? m.model_used.split(':')[0] : 'llm'})`}
                                    </span>
                                    <div style={{
                                      padding: '0.6rem 0.9rem',
                                      borderRadius: '12px',
                                      fontSize: '0.8rem',
                                      lineHeight: 1.45,
                                      backgroundColor: isUser ? '#6d5b8e' : '#ffffff',
                                      color: isUser ? '#ffffff' : '#1e1a17',
                                      border: isUser ? 'none' : '1px solid #ece6df',
                                      boxShadow: '0 2px 5px rgba(0,0,0,0.02)',
                                      whiteSpace: 'pre-wrap'
                                    }}>
                                      {m.content}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.6rem', color: '#8c7e72', textAlign: 'center' }}>
                            <Database size={30} color="#e0d7cd" />
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, maxWidth: '280px' }}>
                              Select an audited conversation in the left column to preview the message log.
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ================= INSPECT SUB-TAB: PROJECTS ================= */}
                  {inspectTab === 'projects' && (
                    <div style={{ width: '100%', height: '100%', display: 'flex' }}>
                      {inspectProjects.length === 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.5rem', color: '#8c7e72', minHeight: '220px' }}>
                          <Database size={26} color="#e0d7cd" />
                          <span style={{ fontSize: '0.75rem' }}>No active project workspaces created by this account.</span>
                        </div>
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex' }}>
                          {/* 1. Left Sidebar: Project workspaces list (30%) */}
                          <div style={{ width: '30%', borderRight: '1px solid #f0eae1', overflowY: 'auto', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', boxSizing: 'border-box' }}>
                            <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#8c7e72', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0.2rem 0.25rem' }}>Project Workspaces</span>
                            {inspectProjects.map(p => {
                              const isActive = selectedInspectProjectId === p.id;
                              return (
                                <div
                                  key={p.id}
                                  onClick={() => {
                                    setSelectedInspectProjectId(p.id);
                                    setExpandedProjectChatId(null);
                                    setProjectChatMessages([]);
                                  }}
                                  style={{
                                    padding: '0.75rem 0.9rem',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s cubic-bezier(0.165, 0.84, 0.44, 1)',
                                    backgroundColor: isActive ? '#ece6df' : '#ffffff',
                                    borderLeft: isActive ? '4px solid #6d5b8e' : '4px solid transparent',
                                    boxShadow: '0 4px 10px rgba(30, 26, 23, 0.02)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.2rem'
                                  }}
                                >
                                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e1a17', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    📁 {p.name}
                                  </span>
                                  <span style={{ fontSize: '0.65rem', color: '#8c7e72', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {p.description || 'No description'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {/* 2. Right Workstation (70%) */}
                          <div style={{ width: '70%', height: '100%', display: 'flex' }}>
                            {(() => {
                              const activeProject = inspectProjects.find(p => p.id === selectedInspectProjectId);
                              if (!activeProject) {
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.5rem', color: '#8c7e72' }}>
                                    <Database size={26} color="#e0d7cd" />
                                    <span style={{ fontSize: '0.75rem' }}>Select a project workspace from the left pane.</span>
                                  </div>
                                );
                              }

                              return (
                                <div style={{ width: '100%', height: '100%', display: 'flex' }}>
                                  
                                  {/* Left details panel: metadata & chats list (42%) */}
                                  <div style={{ width: '42%', borderRight: '1px solid #f0eae1', overflowY: 'auto', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', boxSizing: 'border-box' }}>
                                    {/* Project Info Header */}
                                    <div style={{ paddingBottom: '0.65rem', borderBottom: '1px solid #f0eae1' }}>
                                      <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#1e1a17', fontFamily: 'Outfit, sans-serif' }}>
                                        {activeProject.name}
                                      </h4>
                                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.72rem', color: '#8c7e72', lineHeight: 1.4 }}>
                                        {activeProject.description || 'No description provided.'}
                                      </p>
                                      <span style={{ fontSize: '0.62rem', color: '#8c7e72', display: 'block', marginTop: '0.4rem' }}>
                                        Workspace Created: {new Date(activeProject.created_at).toLocaleDateString()}
                                      </span>
                                    </div>

                                    {/* Chats List */}
                                    <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#8c7e72', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: '0.3rem' }}>
                                      Project Chats ({activeProject.conversations ? activeProject.conversations.length : 0})
                                    </span>
                                    
                                    {!activeProject.conversations || activeProject.conversations.length === 0 ? (
                                      <div style={{ fontSize: '0.72rem', color: '#8c7e72', fontStyle: 'italic', padding: '0.5rem 0' }}>
                                        No chats started within this project.
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        {activeProject.conversations.map((c: any) => {
                                          const isActiveChat = expandedProjectChatId === c.id;
                                          return (
                                            <div
                                              key={c.id}
                                              onClick={() => handleToggleProjectChat(c.id)}
                                              style={{
                                                padding: '0.6rem 0.75rem',
                                                borderRadius: '8px',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                backgroundColor: isActiveChat ? '#ece6df' : '#ffffff',
                                                border: '1px solid',
                                                borderColor: isActiveChat ? '#6d5b8e' : '#f0eae1',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.2rem',
                                                boxShadow: isActiveChat ? '0 4px 10px rgba(0,0,0,0.02)' : 'none'
                                              }}
                                            >
                                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e1a17', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                💬 {c.title || 'Untitled Chat'}
                                              </span>
                                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: '#8c7e72' }}>
                                                <span>{c.selected_model ? c.selected_model.split(':')[0] : 'llm'}</span>
                                                <span style={{ fontWeight: 600 }}>{c.message_count} messages</span>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

                                  {/* Right dialogue panel: message transcripts (58%) */}
                                  <div style={{ width: '58%', overflowY: 'auto', padding: '1rem', backgroundColor: '#fbf9f6', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
                                    {expandedProjectChatId ? (
                                      projectChatMessagesLoading ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.5rem' }}>
                                          <Shield className="loader-spin-anim" size={20} color="#6d5b8e" />
                                          <span style={{ fontSize: '0.72rem', color: '#8c7e72' }}>Streaming dialogue transcript...</span>
                                        </div>
                                      ) : projectChatMessages.length === 0 ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, color: '#8c7e72' }}>
                                          <span style={{ fontSize: '0.75rem' }}>No messages recorded in this conversation.</span>
                                        </div>
                                      ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                          {projectChatMessages.map(m => {
                                            const isUser = m.role === 'user';
                                            return (
                                              <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
                                                <span style={{ fontSize: '0.58rem', fontWeight: 700, color: '#8c7e72', marginBottom: '0.2rem', alignSelf: isUser ? 'flex-end' : 'flex-start' }}>
                                                  {isUser ? 'USER' : `ASSISTANT (${m.model_used ? m.model_used.split(':')[0] : 'llm'})`}
                                                </span>
                                                <div style={{
                                                  padding: '0.55rem 0.8rem',
                                                  borderRadius: '12px',
                                                  fontSize: '0.78rem',
                                                  lineHeight: 1.4,
                                                  backgroundColor: isUser ? '#6d5b8e' : '#ffffff',
                                                  color: isUser ? '#ffffff' : '#1e1a17',
                                                  border: isUser ? 'none' : '1px solid #ece6df',
                                                  boxShadow: '0 2px 5px rgba(0,0,0,0.02)',
                                                  whiteSpace: 'pre-wrap'
                                                }}>
                                                  {m.content}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.5rem', color: '#8c7e72', textAlign: 'center' }}>
                                        <Database size={28} color="#e0d7cd" />
                                        <span style={{ fontSize: '0.75rem', fontWeight: 600, maxWidth: '240px' }}>
                                          Select a project chat from the middle list to inspect full dialogue log.
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                </div>
                              );
                            })()}
                          </div>

                        </div>
                      )}
                    </div>
                  )}

                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '0.8rem 1.5rem',
              borderTop: '1px solid #f0eae1',
              backgroundColor: '#fbf9f6',
              display: 'flex',
              justifyContent: 'flex-end'
            }}>
              <button 
                onClick={() => setSelectedInspectUser(null)}
                style={{
                  backgroundColor: '#6d5b8e',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '0.45rem 1.1rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(109, 91, 142, 0.15)',
                  transition: 'all 0.2s'
                }}
              >
                Close Inspector
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

// Simple utility to round numbers cleanly in UI
const roundPct = (num: number) => {
  if (isNaN(num)) return 0;
  return Math.round(num * 10) / 10;
};

export default AdminPanel;
