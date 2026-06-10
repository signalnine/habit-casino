import { useState } from 'react';
import { HabitProvider, useHabits } from './store/HabitContext';
import { ListTodo, Dices, Trophy, History as HistoryIcon, Settings as SettingsIcon, X } from 'lucide-react';
import HabitList from './components/HabitList';
import RewardWheel from './components/RewardWheel';
import MilestoneJars from './components/MilestoneJars';
import History from './components/History';
import Settings from './components/Settings';
import Auth from './components/Auth';

function AppContent() {
  const { user, loading } = useHabits();
  const [activeTab, setActiveTab] = useState('habits');
  const [showSettings, setShowSettings] = useState(false);

  if (loading) return null;

  return (
    <div style={{ paddingBottom: '80px', minHeight: '100vh', position: 'relative', overflowX: 'hidden' }}>
      {/* Header */}
      <header style={{ padding: '20px 16px', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', position: 'sticky', top: 0, zIndex: 50, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ width: '24px' }}></div>
        <h1 style={{ fontSize: '1.75rem', textAlign: 'center', margin: 0 }} className="text-gradient">Habit Casino</h1>
        {user ? (
          <button onClick={() => setShowSettings(!showSettings)} style={{ background: 'none', border: 'none', color: showSettings ? 'var(--accent-neon-pink)' : 'var(--text-secondary)' }}>
            {showSettings ? <X size={24} /> : <SettingsIcon size={24} />}
          </button>
        ) : (
          <div style={{ width: '24px' }}></div>
        )}
      </header>

      {/* Main Content Area */}
      <main style={{ padding: '20px 16px', maxWidth: '600px', margin: '0 auto' }}>
        {!user ? (
          <Auth />
        ) : showSettings ? (
          <Settings />
        ) : (
          <>
            {activeTab === 'habits' && <HabitList />}
            {activeTab === 'casino' && <RewardWheel />}
            {activeTab === 'jars' && <MilestoneJars />}
            {activeTab === 'history' && <History />}
          </>
        )}
      </main>

      {/* Bottom Navigation for Mobile */}
      {user && !showSettings && (
        <nav style={{
          position: 'fixed', bottom: 0, width: '100%',
          background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-color)',
          display: 'flex', justifyContent: 'space-around', padding: '12px 0',
          paddingBottom: 'env(safe-area-inset-bottom, 12px)', // iOS safe area
          zIndex: 100,
          boxShadow: '0 -4px 20px rgba(0,0,0,0.3)'
        }}>
          <button 
            className="btn" 
            style={{ flexDirection: 'column', background: 'transparent', color: activeTab === 'habits' ? 'var(--accent-neon-blue)' : 'var(--text-muted)' }}
            onClick={() => setActiveTab('habits')}
          >
            <ListTodo size={28} />
            <span style={{ fontSize: '0.75rem', marginTop: '4px', fontWeight: activeTab === 'habits' ? '800' : '600' }}>Habits</span>
          </button>
          
          <button 
            className="btn" 
            style={{ flexDirection: 'column', background: 'transparent', color: activeTab === 'casino' ? 'var(--accent-neon-pink)' : 'var(--text-muted)' }}
            onClick={() => setActiveTab('casino')}
          >
            <Dices size={28} />
            <span style={{ fontSize: '0.75rem', marginTop: '4px', fontWeight: activeTab === 'casino' ? '800' : '600' }}>Casino</span>
          </button>
          
          <button
            className="btn"
            style={{ flexDirection: 'column', background: 'transparent', color: activeTab === 'jars' ? 'var(--accent-gold)' : 'var(--text-muted)' }}
            onClick={() => setActiveTab('jars')}
          >
            <Trophy size={28} />
            <span style={{ fontSize: '0.75rem', marginTop: '4px', fontWeight: activeTab === 'jars' ? '800' : '600' }}>Jars</span>
          </button>

          <button
            className="btn"
            style={{ flexDirection: 'column', background: 'transparent', color: activeTab === 'history' ? 'var(--text-primary)' : 'var(--text-muted)' }}
            onClick={() => setActiveTab('history')}
          >
            <HistoryIcon size={28} />
            <span style={{ fontSize: '0.75rem', marginTop: '4px', fontWeight: activeTab === 'history' ? '800' : '600' }}>History</span>
          </button>
        </nav>
      )}
    </div>
  );
}

export default function App() {
  return (
    <HabitProvider>
      <AppContent />
    </HabitProvider>
  );
}
