import { useState } from 'react';
import confetti from 'canvas-confetti';
import { useHabits } from '../store/HabitContext';

export default function MilestoneJars() {
  const { paperclips, lifetimePaperclips, jars, redeemJar } = useHabits();
  const [redeemingId, setRedeemingId] = useState(null);
  const [error, setError] = useState(null);

  const handleRedeem = async (jar) => {
    setError(null);
    setRedeemingId(jar.id);
    try {
      await redeemJar(jar.id);
      confetti({ particleCount: 200, spread: 100, origin: { y: 0.6 } });
    } catch (e) {
      setError(`${jar.label}: ${e.message}`);
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>Milestone Jars</h2>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', color: 'var(--text-muted)' }}>
          <span>Current: <strong style={{ color: 'var(--accent-gold)' }}>{paperclips}</strong></span>
          <span>Lifetime: <strong>{lifetimePaperclips}</strong></span>
        </div>
      </div>

      {error && (
        <div style={{ color: '#ef4444', textAlign: 'center', fontSize: '0.9rem' }}>{error}</div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {jars.map((jar) => {
          const progress = Math.min((paperclips / jar.target) * 100, 100);
          const canRedeem = paperclips >= jar.target;
          const isRedeeming = redeemingId === jar.id;
          return (
            <div key={jar.id} className="glass-panel" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <span style={{ fontWeight: 'bold' }}>{jar.label}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{Math.min(paperclips, jar.target)} / {jar.target}</span>
              </div>

              <div style={{ height: '24px', background: 'var(--bg-tertiary)', borderRadius: '12px', overflow: 'hidden', position: 'relative' }}>
                <div style={{
                  position: 'absolute', top: 0, left: 0, height: '100%', width: `${progress}%`,
                  background: `linear-gradient(90deg, ${jar.color}, ${jar.color}88)`,
                  transition: 'width 1s ease-in-out'
                }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                <span style={{ fontSize: '0.8rem', color: jar.color }}>{progress.toFixed(1)}%</span>
                {canRedeem && (
                  <button
                    onClick={() => handleRedeem(jar)}
                    disabled={isRedeeming}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      background: jar.color,
                      color: '#fff',
                      fontWeight: 'bold',
                      cursor: isRedeeming ? 'wait' : 'pointer',
                      opacity: isRedeeming ? 0.6 : 1,
                    }}
                  >
                    {isRedeeming ? 'Redeeming…' : `Redeem (-${jar.target})`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
