import { useState } from 'react';
import { useHabits } from '../store/HabitContext';
import { Trash2, LogOut } from 'lucide-react';

export default function Settings() {
  const {
    user, logout,
    habits, jars, tiers, categories,
    addHabit, updateHabit, deleteHabit,
    addJar, deleteJar,
    updateTierMultiplier,
    addCategory, updateCategory, deleteCategory,
  } = useHabits();

  const [habitName, setHabitName] = useState('');
  const [habitBase, setHabitBase] = useState(5);

  const [jarLabel, setJarLabel] = useState('');
  const [jarTarget, setJarTarget] = useState(1000);
  const [jarColor, setJarColor] = useState('#3b82f6');

  const [catName, setCatName] = useState('');
  const [catT1, setCatT1] = useState('');
  const [catT2, setCatT2] = useState('');
  const [catT3, setCatT3] = useState('');

  const submitCategory = () => {
    if (!catName || !catT1 || !catT2 || !catT3) return;
    addCategory(catName, catT1, catT2, catT3);
    setCatName(''); setCatT1(''); setCatT2(''); setCatT3('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>

      <section style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.2rem' }}>Logged in as <strong style={{ color: 'var(--accent-neon-blue)' }}>{user}</strong></h2>
        </div>
        <button className="btn btn-outline" onClick={logout} style={{ color: '#ef4444', borderColor: '#ef4444' }}>
          <LogOut size={16} /> Logout
        </button>
      </section>

      <section>
        <h2 style={{ marginBottom: '16px', fontSize: '1.2rem', color: 'var(--accent-neon-blue)' }}>Manage Habits</h2>
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {habits.map(h => (
            <HabitRow key={h.id} habit={h} onUpdate={updateHabit} onDelete={deleteHabit} />
          ))}
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
            <input type="text" placeholder="Habit Name" value={habitName} onChange={e => setHabitName(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
            <input type="number" min="1" value={habitBase} onChange={e => setHabitBase(Number(e.target.value))} style={{ width: '70px', padding: '8px', borderRadius: '4px' }} title="Base coin value (difficulty)" />
            <button className="btn btn-primary" onClick={() => { if (habitName) { addHabit(habitName, habitBase); setHabitName(''); setHabitBase(5); } }}>Add</button>
          </div>
        </div>
      </section>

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
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => { addJar(jarLabel, jarTarget, jarColor); setJarLabel(''); }}>Add Jar</button>
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 style={{ marginBottom: '16px', fontSize: '1.2rem', color: 'var(--accent-gold)' }}>Reward Categories</h2>
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {categories.map(c => (
            <CategoryRow key={c.id} category={c} onUpdate={updateCategory} onDelete={deleteCategory} />
          ))}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
            <input type="text" placeholder="Category name (e.g. Treats)" value={catName} onChange={e => setCatName(e.target.value)} style={{ padding: '8px', borderRadius: '4px' }} />
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="text" placeholder="Small" value={catT1} onChange={e => setCatT1(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
              <input type="text" placeholder="Medium" value={catT2} onChange={e => setCatT2(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
              <input type="text" placeholder="Big" value={catT3} onChange={e => setCatT3(e.target.value)} style={{ flex: 1, padding: '8px', borderRadius: '4px' }} />
            </div>
            <button className="btn btn-primary" onClick={submitCategory}>Add Category</button>
          </div>
        </div>
      </section>

      <section>
        <h2 style={{ marginBottom: '16px', fontSize: '1.2rem', color: 'var(--accent-neon-pink)' }}>Wheel Multipliers</h2>
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
            Payout = habit base value × slice %
          </div>
          {[1, 2, 3].map(level => {
            const tier = tiers.find(t => t.tier_level === level);
            if (!tier) return null;
            return <MultiplierRow key={tier.id} tier={tier} onSave={updateTierMultiplier} />;
          })}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            <span><span style={{ color: '#f59e0b' }}>●</span> Bonus chance (8%) — free re-spin at 130% payout (compounds)</span>
            <span><span style={{ color: '#fbbf24' }}>●</span> Jackpot chance (2%) — Big slice reward × 2</span>
          </div>
        </div>
      </section>

    </div>
  );
}

function HabitRow({ habit, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(habit.name);
  const [base, setBase] = useState(habit.base_value);

  if (!editing) {
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
        <span>
          {habit.name} <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>(base {habit.base_value})</span>
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => setEditing(true)}>Edit</button>
          <button onClick={() => onDelete(habit.id)} style={{ background: 'none', border: 'none', color: '#ef4444' }}><Trash2 size={18}/></button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
      <input type="text" value={name} onChange={e => setName(e.target.value)} style={{ flex: 1, padding: '6px', borderRadius: '4px' }} />
      <input type="number" min="1" value={base} onChange={e => setBase(Number(e.target.value))} style={{ width: '70px', padding: '6px', borderRadius: '4px' }} />
      <button className="btn btn-primary" style={{ padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => { onUpdate(habit.id, name, base); setEditing(false); }}>Save</button>
      <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => { setName(habit.name); setBase(habit.base_value); setEditing(false); }}>Cancel</button>
    </div>
  );
}

function MultiplierRow({ tier, onSave }) {
  const initialPct = Math.round((tier.coin_multiplier ?? 0) * 100);
  const [pct, setPct] = useState(initialPct);
  const dirty = Number(pct) !== initialPct;
  const probPct = (tier.probability * 100).toFixed(0);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <span style={{ flex: 1, fontSize: '0.9rem' }}>
        <span style={{ color: tier.color }}>●</span> {['Small', 'Medium', 'Big'][tier.tier_level - 1] || `Slice ${tier.tier_level}`} <span style={{ color: 'var(--text-muted)' }}>({probPct}% chance)</span>
      </span>
      <input
        type="number"
        min="0"
        step="10"
        value={pct}
        onChange={e => setPct(Number(e.target.value))}
        style={{ width: '90px', padding: '6px', borderRadius: '4px' }}
      />
      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>%</span>
      <button
        className="btn btn-primary"
        disabled={!dirty}
        style={{ padding: '4px 12px', fontSize: '0.8rem' }}
        onClick={() => onSave(tier.id, Number(pct) / 100)}
      >
        Save
      </button>
    </div>
  );
}

function CategoryRow({ category, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [t1, setT1] = useState(category.t1_label);
  const [t2, setT2] = useState(category.t2_label);
  const [t3, setT3] = useState(category.t3_label);

  if (!editing) {
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
        <span style={{ fontSize: '0.9rem' }}>
          <strong>{category.name}</strong>
          <span style={{ color: 'var(--text-muted)' }}> — {category.t1_label} / {category.t2_label} / {category.t3_label}</span>
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => setEditing(true)}>Edit</button>
          <button onClick={() => onDelete(category.id)} style={{ background: 'none', border: 'none', color: '#ef4444' }}><Trash2 size={18}/></button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
      <input type="text" value={name} onChange={e => setName(e.target.value)} style={{ padding: '6px', borderRadius: '4px' }} />
      <div style={{ display: 'flex', gap: '6px' }}>
        <input type="text" value={t1} onChange={e => setT1(e.target.value)} style={{ flex: 1, padding: '6px', borderRadius: '4px' }} />
        <input type="text" value={t2} onChange={e => setT2(e.target.value)} style={{ flex: 1, padding: '6px', borderRadius: '4px' }} />
        <input type="text" value={t3} onChange={e => setT3(e.target.value)} style={{ flex: 1, padding: '6px', borderRadius: '4px' }} />
      </div>
      <div style={{ display: 'flex', gap: '6px' }}>
        <button className="btn btn-primary" style={{ flex: 1, padding: '6px' }} onClick={() => { onUpdate(category.id, name, t1, t2, t3); setEditing(false); }}>Save</button>
        <button className="btn btn-outline" style={{ flex: 1, padding: '6px' }} onClick={() => { setName(category.name); setT1(category.t1_label); setT2(category.t2_label); setT3(category.t3_label); setEditing(false); }}>Cancel</button>
      </div>
    </div>
  );
}
