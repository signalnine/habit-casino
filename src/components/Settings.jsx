import { useState } from 'react';
import { useHabits } from '../store/HabitContext';
import { Trash2, LogOut } from 'lucide-react';

export default function Settings() {
  const { user, logout, habits, jars, tiers, addHabit, deleteHabit, addJar, deleteJar, addTier, deleteTier } = useHabits();

  const [habitName, setHabitName] = useState('');
  const [habitReward, setHabitReward] = useState(1);

  const [jarLabel, setJarLabel] = useState('');
  const [jarTarget, setJarTarget] = useState(1000);
  const [jarColor, setJarColor] = useState('#3b82f6');

  const [tierLabel, setTierLabel] = useState('');
  const [tierColor, setTierColor] = useState('#f59e0b');
  const [tierProb, setTierProb] = useState(0.1);
  const [tierLevel, setTierLevel] = useState(1);

  const [error, setError] = useState('');

  const handleAddHabit = async () => {
    setError('');
    const name = habitName.trim();
    if (!name) return setError('Habit name is required');
    if (!Number.isFinite(habitReward) || habitReward < 1) return setError('Reward must be at least 1');
    try {
      await addHabit(name, habitReward);
      setHabitName('');
      setHabitReward(1);
    } catch (err) { setError(err.message); }
  };

  const handleAddJar = async () => {
    setError('');
    const label = jarLabel.trim();
    if (!label) return setError('Jar label is required');
    if (!Number.isFinite(jarTarget) || jarTarget < 1) return setError('Target must be at least 1');
    try {
      await addJar(label, jarTarget, jarColor);
      setJarLabel('');
    } catch (err) { setError(err.message); }
  };

  const handleAddTier = async () => {
    setError('');
    const label = tierLabel.trim();
    if (!label) return setError('Tier name is required');
    if (!Number.isFinite(tierProb) || tierProb <= 0 || tierProb > 1) return setError('Probability must be between 0 and 1');
    if (!Number.isFinite(tierLevel) || tierLevel < 0) return setError('Tier level must be 0 or higher');
    try {
      await addTier(label, tierColor, tierProb, tierLevel);
      setTierLabel('');
    } catch (err) { setError(err.message); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      
      {/* USER PROFILE */}
      <section style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.2rem' }}>Logged in as <strong style={{ color: 'var(--accent-neon-blue)' }}>{user}</strong></h2>
        </div>
        <button className="btn btn-outline" onClick={logout} style={{ color: '#ef4444', borderColor: '#ef4444' }}>
          <LogOut size={16} /> Logout
        </button>
      </section>

      {error && (
        <div style={{ color: '#ef4444', fontSize: '0.9rem', textAlign: 'center', background: 'rgba(239, 68, 68, 0.1)', padding: '8px', borderRadius: '4px' }}>
          {error}
        </div>
      )}

      {/* HABITS */}
      <section>
        <h2 style={{ marginBottom: '16px', fontSize: '1.2rem', color: 'var(--accent-neon-blue)' }}>Manage Habits</h2>
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {habits.map(h => (
            <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
              <span>{h.name} (Reward: {h.reward})</span>
              <button onClick={() => deleteHabit(h.id)} style={{ background: 'none', border: 'none', color: '#ef4444' }}><Trash2 size={18}/></button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <input type="text" placeholder="Habit Name" value={habitName} onChange={e => setHabitName(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
            <input type="number" placeholder="Reward" value={habitReward} onChange={e => setHabitReward(Number(e.target.value))} style={{ width: '60px', padding: '8px', borderRadius: '4px' }} />
            <button className="btn btn-primary" onClick={handleAddHabit}>Add</button>
          </div>
        </div>
      </section>

      {/* JARS */}
      <section>
        <h2 style={{ marginBottom: '16px', fontSize: '1.2rem', color: 'var(--accent-gold)' }}>Manage Jars</h2>
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {jars.map(j => (
            <div key={j.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
              <span><span style={{color: j.color}}>●</span> {j.label} (Target: {j.target})</span>
              <button onClick={() => deleteJar(j.id)} style={{ background: 'none', border: 'none', color: '#ef4444' }}><Trash2 size={18}/></button>
            </div>
          ))}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="text" placeholder="Jar Label" value={jarLabel} onChange={e => setJarLabel(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
              <input type="number" placeholder="Target" value={jarTarget} onChange={e => setJarTarget(Number(e.target.value))} style={{ width: '80px', padding: '8px', borderRadius: '4px' }} />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="color" value={jarColor} onChange={e => setJarColor(e.target.value)} style={{ width: '40px', height: '36px', padding: '0' }} />
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleAddJar}>Add Jar</button>
            </div>
          </div>
        </div>
      </section>

      {/* TIERS */}
      <section>
        <h2 style={{ marginBottom: '16px', fontSize: '1.2rem', color: 'var(--accent-neon-pink)' }}>Manage Wheel Tiers</h2>
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {tiers.map(t => (
            <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
              <span style={{ fontSize: '0.85rem' }}><span style={{color: t.color}}>●</span> {t.label} (lvl {t.tier_level}, {(t.probability * 100).toFixed(0)}%)</span>
              <button onClick={() => deleteTier(t.id)} style={{ background: 'none', border: 'none', color: '#ef4444' }}><Trash2 size={18}/></button>
            </div>
          ))}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="text" placeholder="Tier Name" value={tierLabel} onChange={e => setTierLabel(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
              <input type="number" placeholder="Cost Lvl" value={tierLevel} onChange={e => setTierLevel(Number(e.target.value))} style={{ width: '60px', padding: '8px', borderRadius: '4px' }} />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="color" value={tierColor} onChange={e => setTierColor(e.target.value)} style={{ width: '40px', height: '36px', padding: '0' }} />
              <input type="number" step="0.01" placeholder="Prob (e.g 0.1)" value={tierProb} onChange={e => setTierProb(Number(e.target.value))} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
              <button className="btn btn-primary" onClick={handleAddTier}>Add Tier</button>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
