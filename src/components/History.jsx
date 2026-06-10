import { useMemo } from 'react';
import { useHabits } from '../store/HabitContext';
import { ListTodo, Dices, Trophy } from 'lucide-react';

const fmt = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const dayKeyFmt = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const iconFor = (type) => {
  if (type === 'habit_complete') return <ListTodo size={16} color="var(--accent-neon-blue)" />;
  if (type === 'spin') return <Dices size={16} color="var(--accent-neon-pink)" />;
  if (type === 'redeem') return <Trophy size={16} color="var(--accent-gold)" />;
  return null;
};

export default function History() {
  const { activity } = useHabits();

  const groups = useMemo(() => {
    const out = new Map();
    for (const ev of activity) {
      const date = new Date(ev.created_at * 1000);
      const key = dayKeyFmt.format(date);
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(ev);
    }
    return Array.from(out.entries());
  }, [activity]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '4px' }}>Activity</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{activity.length} recent events</p>
      </div>

      {activity.length === 0 ? (
        <div className="glass-panel" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Nothing here yet. Complete a habit to start the log.
        </div>
      ) : (
        groups.map(([day, events]) => (
          <section key={day} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}>{day}</h3>
            <div className="glass-panel" style={{ padding: '8px 0' }}>
              {events.map((ev, i) => {
                const date = new Date(ev.created_at * 1000);
                const sign = ev.coin_delta > 0 ? '+' : '';
                const deltaColor = ev.coin_delta > 0 ? 'var(--accent-gold)' : ev.coin_delta < 0 ? '#ef4444' : 'var(--text-muted)';
                return (
                  <div key={ev.id} style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '8px 14px',
                    borderTop: i === 0 ? 'none' : '1px solid var(--border-color)',
                  }}>
                    <div style={{ flexShrink: 0 }}>{iconFor(ev.event_type)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ev.summary}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{fmt.format(date)}</div>
                    </div>
                    {ev.coin_delta !== 0 && (
                      <div style={{ flexShrink: 0, color: deltaColor, fontWeight: 'bold', fontSize: '0.9rem' }}>
                        {sign}{ev.coin_delta}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
