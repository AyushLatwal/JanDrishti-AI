import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import {
  Home, Activity, BarChart2, MessageSquare, Lightbulb, Bell,
  Settings as SettingsIcon, X, Menu, Flame, Users, Send, ShieldCheck, Plug, ShieldAlert, MapPin,
} from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import Overview from './pages/Overview';
import SchemeMonitoring from './pages/SchemeMonitoring';
import PlatformAnalytics from './pages/PlatformAnalytics';
import PublicSentiment from './pages/PublicSentiment';
import ViralContent from './pages/ViralContent';
import InfluencerIntelligence from './pages/InfluencerIntelligence';
import OutreachCollaboration from './pages/OutreachCollaboration';
import AIRecommendations from './pages/AIRecommendations';
import ProblemDetection from './pages/ProblemDetection';
import GeoHeatmap from './pages/GeoHeatmap';
import SettingsPage from './pages/SettingsPage';
import ProblemChatbot from './components/ProblemChatbot';
import './App.css';

const NAV_GROUPS = [
  {
    label: 'Analytics',
    items: [
      { name: 'Overview', path: '/', icon: Home },
      { name: 'Platform Analytics', path: '/platforms', icon: BarChart2 },
      { name: 'Viral Content', path: '/viral', icon: Flame },
      { name: 'Problem Heatmap', path: '/heatmap', icon: MapPin },
    ],
  },
  {
    label: 'Schemes & AI',
    items: [
      { name: 'Scheme Monitoring', path: '/schemes', icon: Activity },
      { name: 'Problem Detection', path: '/problems', icon: ShieldAlert },
      { name: 'AI Recommendations', path: '/ai-insights', icon: Lightbulb },
    ],
  },
  {
    label: 'Public & Creators',
    items: [
      { name: 'Public Sentiment', path: '/sentiment', icon: MessageSquare },
      { name: 'Influencers', path: '/influencers', icon: Users },
      { name: 'Gov Outreach', path: '/outreach', icon: Send },
    ],
  },
  {
    label: 'System',
    items: [
      { name: 'Integrations & Logs', path: '/settings', icon: Plug },
    ],
  },
];

const ROUTE_TITLES = {
  '/': 'Overview',
  '/schemes': 'Scheme Monitoring',
  '/platforms': 'Platform Analytics',
  '/sentiment': 'Public Sentiment',
  '/viral': 'Viral Content',
  '/heatmap': 'Geographic Problem Heatmap',
  '/influencers': 'Influencer Intelligence',
  '/outreach': 'Government Outreach',
  '/problems': 'AI Public Problem Detection',
  '/ai-insights': 'AI Recommendations',
  '/settings': 'Settings & Integrations',
};

const Sidebar = ({ isOpen, setIsOpen }) => {
  const location = useLocation();

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      <div className="sidebar-header">
        <div className="brand-lockup">
          <div className="brand-icon">
            <ShieldCheck size={17} />
          </div>
          <span className="logo-text">JanDrishti AI</span>
        </div>
        <button className="menu-toggle" onClick={() => setIsOpen(false)}>
          <X size={20} />
        </button>
      </div>

      <nav className="nav-menu">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="nav-group-label">{group.label}</div>
            <div className="nav-group-items">
              {group.items.map((item) => (
                <Link
                  key={item.name}
                  to={item.path}
                  onClick={() => setIsOpen(false)}
                  className={`nav-item ${location.pathname === item.path ? 'active' : ''}`}
                >
                  <item.icon size={16} />
                  {item.name}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <Link to="/outreach" className="sidebar-cta" onClick={() => setIsOpen(false)}>
          <Users size={15} /> Creator Outreach
        </Link>
        <div className="version-tag">Live API • v1.0</div>
      </div>
    </aside>
  );
};

const Topbar = ({ setIsOpen }) => {
  const location = useLocation();
  const title = ROUTE_TITLES[location.pathname] || 'JanDrishti AI';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="menu-toggle" onClick={() => setIsOpen(true)}>
          <Menu size={20} />
        </button>
        <h1 className="topbar-title">{title}</h1>
      </div>
      <div className="topbar-right">
        <Link to="/settings" className="icon-btn" title="Settings & Integrations">
          <SettingsIcon size={17} />
        </Link>
        <Link to="/ai-insights" className="icon-btn" title="AI Insights">
          <Bell size={17} />
        </Link>
        <div className="avatar-sm" title="Nodal Officer">
          NO
        </div>
      </div>
    </header>
  );
};

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <AuthProvider>
      <Router>
        <div className="app-container">
          <div
            className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
            onClick={() => setSidebarOpen(false)}
          />
          <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
          <div className="main-wrapper">
            <Topbar setIsOpen={setSidebarOpen} />
            <main className="content-area">
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/schemes" element={<SchemeMonitoring />} />
                <Route path="/platforms" element={<PlatformAnalytics />} />
                <Route path="/sentiment" element={<PublicSentiment />} />
                <Route path="/viral" element={<ViralContent />} />
                <Route path="/heatmap" element={<GeoHeatmap />} />
                <Route path="/influencers" element={<InfluencerIntelligence />} />
                <Route path="/outreach" element={<OutreachCollaboration />} />
                <Route path="/problems" element={<ProblemDetection />} />
                <Route path="/ai-insights" element={<AIRecommendations />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Routes>
            </main>
          </div>
          <ProblemChatbot />
        </div>
      </Router>
    </AuthProvider>
  );
}
