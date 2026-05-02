import { useHabits } from '../store/HabitContext';

export default function MilestoneJars() {
  const { lifetimePaperclips, jars } = useHabits();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>Milestone Jars</h2>
        <p style={{ color: 'var(--text-muted)' }}>Lifetime Coins: <strong style={{ color: 'var(--accent-gold)' }}>{lifetimePaperclips}</strong></p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {jars.map((jar) => {
          const progress = Math.min((lifetimePaperclips / jar.target) * 100, 100);
          return (
            <div key={jar.id} className="glass-panel" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <span style={{ fontWeight: 'bold' }}>{jar.label}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{lifetimePaperclips} / {jar.target}</span>
              </div>
              
              {/* Progress Bar resembling a jar fill */}
              <div style={{ height: '24px', background: 'var(--bg-tertiary)', borderRadius: '12px', overflow: 'hidden', position: 'relative' }}>
                <div style={{ 
                  position: 'absolute', top: 0, left: 0, height: '100%', width: `${progress}%`,
                  background: `linear-gradient(90deg, ${jar.color}, ${jar.color}88)`,
                  transition: 'width 1s ease-in-out'
                }} />
              </div>
              <div style={{ textAlign: 'right', marginTop: '8px', fontSize: '0.8rem', color: jar.color }}>
                {progress.toFixed(1)}%
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
