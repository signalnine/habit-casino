import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useHabits } from '../store/HabitContext';
import { RotateCw, Clock, X } from 'lucide-react';
import confetti from 'canvas-confetti';

// A simple bonus modal for the 10-minute discount logic
function BonusModal({ onClose }) {
  // Hardcoded for MVP logic as requested
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.8)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass-panel" style={{ padding: '24px', width: '90%', maxWidth: '400px', position: 'relative', textAlign: 'center' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: '10px', right: '10px', background: 'none', border: 'none', color: 'var(--text-muted)' }}><X /></button>
        <h2 style={{ fontSize: '1.5rem', color: 'var(--accent-gold)', marginBottom: '16px' }}>BONUS ROUND</h2>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '20px 0' }}>
          <Clock size={48} color="var(--accent-neon-pink)" />
        </div>
        <p style={{ marginBottom: '16px', fontSize: '1.1rem' }}>You have <strong>10 Minutes</strong> to complete a habit for a 50% discount to win a free Golden Coin!</p>
        <button className="btn btn-primary" onClick={onClose}>Start Timer</button>
      </motion.div>
    </div>
  );
}

export default function RewardWheel() {
  const { inventory, spendInventory, spinTokens, spendSpinToken, tiers } = useHabits();
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null);
  const [nearMissMsg, setNearMissMsg] = useState(null);
  const [activeTierLevel, setActiveTierLevel] = useState(1);
  const [showBonus, setShowBonus] = useState(false);

  if (!tiers || tiers.length === 0) return <div>No tiers configured in Settings!</div>;

  const SLICE_ANGLE = 360 / tiers.length;

  const hasGolden = inventory.find(i => i.color === 'Golden' && i.quantity >= 1);
  const colorsWithTwo = inventory.filter(i => i.color !== 'Golden' && i.quantity >= 2);
  const colorsWithThree = inventory.filter(i => i.color !== 'Golden' && i.quantity >= 3);

  const activateTier2 = () => {
    if (colorsWithTwo.length > 0) {
      spendInventory(colorsWithTwo[0].color, 2).then(success => { if (success) setActiveTierLevel(2); });
    }
  };

  const activateTier3 = () => {
    if (colorsWithThree.length > 0) {
      spendInventory(colorsWithThree[0].color, 3).then(success => { if (success) setActiveTierLevel(3); });
    } else if (hasGolden) {
      spendInventory('Golden', 1).then(success => { if (success) setActiveTierLevel(3); });
    }
  };

  const spin = async () => {
    if (isSpinning) return;
    if (spinTokens < 1) {
      alert("You need a Spin Token! Go complete a habit.");
      return;
    }

    const success = await spendSpinToken();
    if (!success) return;

    setIsSpinning(true);
    setResult(null);
    setNearMissMsg(null);
    setShowBonus(false);

    // Physical wheel always has a random physical landing based on original probabilities.
    // Normalize so user-configured tiers don't have to sum to exactly 1.0.
    const totalProb = tiers.reduce((sum, t) => sum + t.probability, 0) || 1;
    const rand = Math.random() * totalProb;
    let cumulative = 0;
    let selectedIndex = tiers.length - 1;
    for (let i = 0; i < tiers.length; i++) {
      cumulative += tiers[i].probability;
      if (rand <= cumulative) {
        selectedIndex = i;
        break;
      }
    }

    const physicalLandingTier = tiers[selectedIndex];

    // Calculate rotation to land in the center of the slice
    const spinSpins = 5; 
    const sliceCenter = (selectedIndex * SLICE_ANGLE) + (SLICE_ANGLE / 2);
    const targetRotation = rotation + (spinSpins * 360) + (360 - sliceCenter);

    setRotation(targetRotation);

    setTimeout(() => {
      setIsSpinning(false);
      
      let actualPrize = physicalLandingTier;

      // True Near Miss Logic!
      // If landed on Tier 2 or 3, but haven't unlocked it, downgrade to Tier 1
      if (physicalLandingTier.tier_level > activeTierLevel && physicalLandingTier.tier_level !== 0 && physicalLandingTier.tier_level !== 4) {
        actualPrize = tiers.find(t => t.tier_level === 1) || tiers[0];
        setNearMissMsg(`NEAR MISS! You physically landed on ${physicalLandingTier.label}, but because you only unlocked Tier ${activeTierLevel}, you were downgraded to ${actualPrize.label}.`);
      }

      setResult(actualPrize);
      
      // Reset active tier back to 1 after spin
      setActiveTierLevel(1);

      if (actualPrize.tier_level === 0 || actualPrize.label.toLowerCase().includes('bonus')) {
        setShowBonus(true);
        confetti({ particleCount: 50, spread: 80, origin: { y: 0.8 } });
      } else if (actualPrize.label.toLowerCase().includes('jackpot')) {
        confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } });
      } else {
        confetti({ particleCount: 30, spread: 50, origin: { y: 0.8 } });
      }
    }, 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', alignItems: 'center', paddingBottom: '24px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>Reward Wheel</h2>
        <p style={{ color: 'var(--text-muted)' }}>Spin Tokens: <strong style={{ color: 'var(--accent-neon-pink)' }}>{spinTokens}</strong></p>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button className={`btn ${activeTierLevel >= 1 ? 'btn-primary' : 'btn-outline'}`} disabled>Tier 1 (Active)</button>
        <button 
          className={`btn ${activeTierLevel >= 2 ? 'btn-primary' : 'btn-outline'}`} 
          onClick={activateTier2}
          disabled={colorsWithTwo.length === 0 || activeTierLevel >= 2}
        >
          {activeTierLevel >= 2 ? 'Tier 2 Active' : 'Pay 2 Matches -> Tier 2'}
        </button>
        <button 
          className={`btn ${activeTierLevel >= 3 ? 'btn-primary' : 'btn-outline'}`} 
          onClick={activateTier3}
          disabled={(colorsWithThree.length === 0 && !hasGolden) || activeTierLevel >= 3}
          style={hasGolden && activeTierLevel < 3 ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' } : {}}
        >
          {activeTierLevel >= 3 ? 'Tier 3 Active' : (hasGolden ? 'Spend Golden Coin!' : 'Pay 3 Matches -> Tier 3')}
        </button>
      </div>

      <div style={{ position: 'relative', width: '280px', height: '280px', margin: '20px auto' }}>
        {/* Pointer */}
        <div style={{
          position: 'absolute', top: '-15px', left: '50%', transform: 'translateX(-50%)',
          width: 0, height: 0, borderLeft: '15px solid transparent', borderRight: '15px solid transparent',
          borderTop: '25px solid white', zIndex: 10
        }} />
        
        {/* Border Container */}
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
            background: `conic-gradient(${tiers.map((p, i) => `${p.color} ${i * SLICE_ANGLE}deg ${(i + 1) * SLICE_ANGLE}deg`).join(', ')})`,
            clipPath: 'circle(50% at 50% 50%)'
          }}
        >
          {tiers.map((prize, i) => {
            const angle = (i * SLICE_ANGLE) + (SLICE_ANGLE / 2);
            return (
              <div key={prize.id} style={{
                position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                transform: `rotate(${angle}deg)`, pointerEvents: 'none'
              }}>
                <div style={{
                  position: 'absolute', top: '12%', left: '50%', transform: 'translateX(-50%)',
                  color: 'white', fontWeight: 'bold', fontSize: '0.9rem', textShadow: '0 1px 4px rgba(0,0,0,0.8)',
                  textAlign: 'center', width: '60px'
                }}>
                  {prize.label}
                </div>
              </div>
            );
          })}
        </motion.div>
      </div>

      <button className="btn btn-gold" onClick={spin} disabled={isSpinning || spinTokens < 1} style={{ width: '100%', padding: '16px', fontSize: '1.2rem' }}>
        <RotateCw size={24} className={isSpinning ? "spin-anim" : ""} />
        {isSpinning ? 'Spinning...' : 'SPIN THE WHEEL'}
      </button>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="glass-panel" style={{ padding: '16px', width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {nearMissMsg && <div style={{ color: '#ef4444', fontWeight: 'bold', fontSize: '0.9rem', marginBottom: '8px' }}>{nearMissMsg}</div>}
            <h3 style={{ fontSize: '1.5rem', color: result.color }}>You won: {result.label}!</h3>
            <p style={{ color: 'var(--text-muted)' }}>Enjoy your reward.</p>
          </motion.div>
        )}
      </AnimatePresence>

      {showBonus && <BonusModal onClose={() => setShowBonus(false)} />}
    </div>
  );
}
