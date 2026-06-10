import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useHabits } from '../store/HabitContext';
import { RotateCw } from 'lucide-react';
import confetti from 'canvas-confetti';

const tierLabel = (tier, category) => {
  if (tier.tier_level === 0) return 'Bonus';
  if (tier.tier_level === 4) return 'Jackpot';
  if (!category) return '';
  if (tier.tier_level === 1) return category.t1_label;
  if (tier.tier_level === 2) return category.t2_label;
  if (tier.tier_level === 3) return category.t3_label;
  return '';
};

// Returns [{ tier, startDeg, endDeg, centerDeg }] given an ordered tier list
const computeSlices = (tiers) => {
  const total = tiers.reduce((s, t) => s + (t.probability ?? 0), 0) || 1;
  let cursor = 0;
  return tiers.map(tier => {
    const span = (tier.probability / total) * 360;
    const startDeg = cursor;
    const endDeg = cursor + span;
    cursor = endDeg;
    return { tier, startDeg, endDeg, centerDeg: startDeg + span / 2 };
  });
};

export default function RewardWheel() {
  const { spinTokens, tiers, categories, playSpin } = useHabits();
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null);
  const [pendingMultiplier, setPendingMultiplier] = useState(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedTokenId, setSelectedTokenId] = useState('');

  const sortedTokens = useMemo(
    () => [...(spinTokens || [])].sort((a, b) => b.base_value - a.base_value || a.id - b.id),
    [spinTokens]
  );

  // Default token = highest base value
  useEffect(() => {
    if (!selectedTokenId && sortedTokens.length > 0) {
      setSelectedTokenId(String(sortedTokens[0].id));
    } else if (selectedTokenId && !sortedTokens.find(t => String(t.id) === selectedTokenId)) {
      setSelectedTokenId(sortedTokens.length > 0 ? String(sortedTokens[0].id) : '');
    }
  }, [sortedTokens, selectedTokenId]);

  if (!tiers || tiers.length === 0) return <div>No wheel slices configured in Settings!</div>;
  if (!categories || categories.length === 0) {
    return <div style={{ textAlign: 'center', padding: '32px' }}>
      <h2 style={{ marginBottom: '12px' }}>No reward categories yet</h2>
      <p style={{ color: 'var(--text-muted)' }}>Add one in Settings to start spinning.</p>
    </div>;
  }

  const slices = useMemo(() => computeSlices(tiers), [tiers]);
  const conicStops = slices
    .map(s => `${s.tier.color} ${s.startDeg}deg ${s.endDeg}deg`)
    .join(', ');
  const selectedCategory = categories.find(c => c.id === Number(selectedCategoryId));
  const selectedToken = sortedTokens.find(t => String(t.id) === selectedTokenId);
  const canSpin = !isSpinning && selectedCategory && selectedToken;

  const t3 = tiers.find(t => t.tier_level === 3);
  const previewLine = selectedToken && t3
    ? `Preview: Small → ${Math.round(selectedToken.base_value * (tiers.find(t=>t.tier_level===1)?.coin_multiplier ?? 0) * pendingMultiplier)}, Medium → ${Math.round(selectedToken.base_value * (tiers.find(t=>t.tier_level===2)?.coin_multiplier ?? 0) * pendingMultiplier)}, Big → ${Math.round(selectedToken.base_value * t3.coin_multiplier * pendingMultiplier)}, Jackpot → ${Math.round(selectedToken.base_value * t3.coin_multiplier * 2 * pendingMultiplier)} coins`
    : null;

  const spin = async () => {
    if (!canSpin) return;

    const currentMultiplier = pendingMultiplier;
    const currentCategory = selectedCategory;
    const currentToken = selectedToken;

    setIsSpinning(true);
    setResult(null);

    const rand = Math.random();
    let cumulative = 0;
    let selectedIndex = 0;
    for (let i = 0; i < tiers.length; i++) {
      cumulative += tiers[i].probability;
      if (rand <= cumulative) {
        selectedIndex = i;
        break;
      }
    }
    const landing = tiers[selectedIndex];

    const spinSpins = 5;
    const sliceCenter = slices[selectedIndex].centerDeg;
    // Target angle (mod 360) where slice center sits under the top pointer.
    const targetMod = ((360 - sliceCenter) % 360 + 360) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    let delta = targetMod - currentMod;
    if (delta <= 0) delta += 360;
    const targetRotation = rotation + (spinSpins * 360) + delta;
    setRotation(targetRotation);

    setTimeout(async () => {
      setIsSpinning(false);
      try {
        const play = await playSpin(currentToken.id, landing.id, currentCategory.id, currentMultiplier);
        const isBonus = landing.tier_level === 0;
        const isJackpot = landing.tier_level === 4;

        if (isBonus) {
          const nextMult = currentMultiplier * 1.3;
          setPendingMultiplier(nextMult);
          setResult({
            kind: 'bonus',
            label: 'BONUS!',
            sub: `Free re-spin coming up at ${nextMult.toFixed(2)}× payout — pick a token`,
            color: landing.color,
          });
          confetti({ particleCount: 60, spread: 80, origin: { y: 0.7 } });
        } else if (isJackpot) {
          setPendingMultiplier(1);
          setResult({
            kind: 'jackpot',
            label: `JACKPOT! ${currentCategory.t3_label}`,
            sub: `+${play.awarded} coins (${currentToken.habit_name} · base ${currentToken.base_value})`,
            color: landing.color,
          });
          confetti({ particleCount: 200, spread: 120, origin: { y: 0.6 } });
        } else {
          setPendingMultiplier(1);
          setResult({
            kind: 'tier',
            label: tierLabel(landing, currentCategory),
            sub: `+${play.awarded} coins (${currentToken.habit_name} · base ${currentToken.base_value})`,
            color: landing.color,
          });
          confetti({ particleCount: 40, spread: 60, origin: { y: 0.8 } });
        }

        setSelectedCategoryId('');
      } catch (e) {
        setResult({ kind: 'error', label: 'Error', sub: e.message, color: '#ef4444' });
        setPendingMultiplier(1);
      }
    }, 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center', paddingBottom: '24px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>Reward Wheel</h2>
        <p style={{ color: 'var(--text-muted)' }}>
          Spin Tokens: <strong style={{ color: 'var(--accent-neon-pink)' }}>{spinTokens.length}</strong>
          {pendingMultiplier > 1 && (
            <span style={{ marginLeft: '12px', color: 'var(--accent-gold)' }}>
              Bonus carry: {pendingMultiplier.toFixed(2)}× payout
            </span>
          )}
        </p>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Token to spin (highest base default):
        </label>
        <select
          value={selectedTokenId}
          onChange={e => setSelectedTokenId(e.target.value)}
          disabled={isSpinning || sortedTokens.length === 0}
          style={{ padding: '10px', borderRadius: '6px', fontSize: '1rem' }}
        >
          {sortedTokens.length === 0 ? (
            <option value="">No tokens — complete a habit first</option>
          ) : (
            sortedTokens.map(t => (
              <option key={t.id} value={t.id}>
                {t.habit_name} · base {t.base_value}
              </option>
            ))
          )}
        </select>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Reward category for this spin:
        </label>
        <select
          value={selectedCategoryId}
          onChange={e => setSelectedCategoryId(e.target.value)}
          disabled={isSpinning}
          style={{ padding: '10px', borderRadius: '6px', fontSize: '1rem' }}
        >
          <option value="">— select —</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.t1_label} / {c.t2_label} / {c.t3_label})
            </option>
          ))}
        </select>
      </div>

      {previewLine && (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          {previewLine}
        </div>
      )}

      <div style={{ position: 'relative', width: '280px', height: '280px', margin: '12px auto' }}>
        <div style={{
          position: 'absolute', top: '-15px', left: '50%', transform: 'translateX(-50%)',
          width: 0, height: 0, borderLeft: '15px solid transparent', borderRight: '15px solid transparent',
          borderTop: '25px solid white', zIndex: 10
        }} />

        <div style={{
          width: '100%', height: '100%', borderRadius: '50%',
          border: '4px solid var(--border-color)', boxShadow: '0 0 20px rgba(0,0,0,0.5)',
          position: 'absolute', top: 0, left: 0, zIndex: 5, pointerEvents: 'none'
        }} />

        <motion.div
          animate={{ rotate: rotation }}
          transition={{ duration: 3, type: "spring", bounce: 0.1, damping: 20 }}
          style={{
            width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', position: 'relative',
            background: `conic-gradient(${conicStops})`,
            clipPath: 'circle(50% at 50% 50%)'
          }}
        >
          {slices.map(({ tier, centerDeg, startDeg, endDeg }) => {
            const span = endDeg - startDeg;
            const showLabel = span >= 12;
            const fontSize = span < 25 ? '0.6rem' : '0.8rem';
            const labelWidth = Math.min(80, Math.max(40, span * 1.5));
            return (
              <div key={tier.id} style={{
                position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                transform: `rotate(${centerDeg}deg)`, pointerEvents: 'none'
              }}>
                {showLabel && (
                  <div style={{
                    position: 'absolute', top: '10%', left: '50%', transform: 'translateX(-50%)',
                    color: 'white', fontWeight: 'bold', fontSize, textShadow: '0 1px 4px rgba(0,0,0,0.8)',
                    textAlign: 'center', width: `${labelWidth}px`, lineHeight: 1.1,
                  }}>
                    {tierLabel(tier, selectedCategory)}
                  </div>
                )}
              </div>
            );
          })}
        </motion.div>
      </div>

      <button
        className="btn btn-gold"
        onClick={spin}
        disabled={!canSpin}
        style={{ width: '100%', padding: '16px', fontSize: '1.2rem' }}
      >
        <RotateCw size={24} className={isSpinning ? "spin-anim" : ""} />
        {isSpinning ? 'Spinning...' : (pendingMultiplier > 1 ? 'BONUS SPIN' : 'SPIN THE WHEEL')}
      </button>

      {!canSpin && !isSpinning && (
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {sortedTokens.length === 0 ? 'Complete a habit to earn a token.' : !selectedCategory ? 'Pick a category to enable spinning.' : ''}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="glass-panel"
            style={{ padding: '16px', width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' }}
          >
            <h3 style={{ fontSize: '1.5rem', color: result.color }}>{result.label}</h3>
            {result.sub && <p style={{ color: 'var(--text-muted)' }}>{result.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
