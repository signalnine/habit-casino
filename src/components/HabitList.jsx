import { useHabits } from '../store/HabitContext';
import { Plus, Dices, Coins } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function HabitList() {
  const { habits, completeHabit, spinTokens, paperclips } = useHabits();

  const handleComplete = async (id) => {
    await completeHabit(id);
    confetti({
      particleCount: 30,
      spread: 60,
      origin: { y: 0.8 },
      colors: ['#3b82f6', '#ec4899', '#10b981']
    });
  };

  const tokenSummary = (() => {
    if (!spinTokens || spinTokens.length === 0) return null;
    const byHabit = new Map();
    for (const t of spinTokens) {
      const key = `${t.habit_name}·${t.base_value}`;
      byHabit.set(key, (byHabit.get(key) || 0) + 1);
    }
    return Array.from(byHabit.entries()).map(([k, n]) => `${n}× ${k}`).join(', ');
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-neon-pink)' }}>
            <Dices size={20} />
            <span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{spinTokens.length}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Spin Tokens</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-gold)' }}>
            <Coins size={20} />
            <span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{paperclips}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Coins</span>
          </div>
        </div>
        {tokenSummary && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            {tokenSummary}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {habits.map(habit => (
          <div key={habit.id} className="glass-panel" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>{habit.name}</h3>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Earn 1 Spin Token (base value: {habit.base_value})
              </span>
            </div>
            <button
              className="btn btn-primary"
              onClick={() => handleComplete(habit.id)}
              style={{ borderRadius: 'var(--radius-full)', width: '40px', height: '40px', padding: 0 }}
            >
              <Plus size={20} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
