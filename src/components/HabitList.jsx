import { useHabits } from '../store/HabitContext';
import { Plus, Dices } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function HabitList() {
  const { habits, completeHabit, inventory, spinTokens } = useHabits();

  const handleComplete = async (id) => {
    const earnedClips = await completeHabit(id);
    if (earnedClips) {
      confetti({
        particleCount: 30,
        spread: 60,
        origin: { y: 0.8 },
        colors: ['#3b82f6', '#ec4899', '#10b981']
      });
      if (earnedClips.includes('Golden')) {
         alert('🎉 You found a Golden Coin! This activates all wheel tiers!');
      }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.25rem' }}>Your Inventory</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-neon-pink)' }}>
            <span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{spinTokens} Spin Tokens</span>
            <Dices size={20} />
          </div>
        </div>
        
        {inventory && inventory.length > 0 ? (
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {inventory.map(item => {
               let bg = item.color.toLowerCase();
               if (item.color === 'Golden') bg = 'var(--accent-gold)';
               return (
                 <div key={item.color} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.1)', padding: '6px 12px', borderRadius: '4px' }}>
                   <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: bg, display: 'inline-block' }}></span>
                   <span style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>{item.quantity}</span>
                 </div>
               );
            })}
          </div>
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No coins yet. Do some habits!</span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {habits.map(habit => (
          <div key={habit.id} className="glass-panel" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>{habit.name}</h3>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Earn {habit.reward} Spin Token{habit.reward > 1 ? 's' : ''} & Coin{habit.reward > 1 ? 's' : ''}</span>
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
