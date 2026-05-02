import { createContext, useContext, useState, useEffect } from 'react';

const HabitContext = createContext();

export const useHabits = () => useContext(HabitContext);

export const HabitProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [user, setUser] = useState(localStorage.getItem('username') || null);

  const [paperclips, setPaperclips] = useState(0);
  const [lifetimePaperclips, setLifetimePaperclips] = useState(0);
  const [habits, setHabits] = useState([]);
  const [jars, setJars] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);

  const authFetch = async (url, options = {}) => {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 || res.status === 403) {
      logout();
      throw new Error("Unauthorized");
    }
    return res;
  };

  const login = async (username, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setToken(data.token);
    setUser(data.username);
    localStorage.setItem('token', data.token);
    localStorage.setItem('username', data.username);
  };

  const register = async (username, password) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setToken(data.token);
    setUser(data.username);
    localStorage.setItem('token', data.token);
    localStorage.setItem('username', data.username);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    setPaperclips(0);
    setLifetimePaperclips(0);
    setHabits([]);
    setJars([]);
    setTiers([]);
  };

  const [spinTokens, setSpinTokens] = useState(0);
  const [inventory, setInventory] = useState([]);

  const fetchData = async () => {
    try {
      const [statsRes, habitsRes, jarsRes, tiersRes, invRes] = await Promise.all([
        authFetch('/api/stats'), authFetch('/api/habits'), authFetch('/api/jars'), authFetch('/api/tiers'), authFetch('/api/inventory')
      ]);
      const stats = await statsRes.json();
      setPaperclips(stats.paperclips || 0);
      setLifetimePaperclips(stats.lifetime_paperclips || 0);
      setSpinTokens(stats.spin_tokens || 0);
      setHabits(await habitsRes.json());
      setJars(await jarsRes.json());
      setTiers(await tiersRes.json());
      setInventory(await invRes.json());
    } catch (e) {
      console.error("Failed to fetch API", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [token]);

  const completeHabit = async (id) => {
    const habit = habits.find(h => h.id === id);
    if (!habit) return;
    try {
      const res = await authFetch(`/api/habits/${id}/complete`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setPaperclips(data.stats.paperclips);
        setLifetimePaperclips(data.stats.lifetime_paperclips);
        setSpinTokens(data.stats.spin_tokens);
        setInventory(data.inventory);
        return data.earnedClips;
      }
    } catch (e) {
      console.error("Failed to complete habit on server", e);
    }
  };

  const spendSpinToken = async () => {
    if (spinTokens < 1) return false;
    try {
      const res = await authFetch('/api/spins/spend', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setSpinTokens(data.stats.spin_tokens);
        return true;
      }
    } catch (e) {
      console.error(e);
    }
    return false;
  };

  const spendInventory = async (color, quantity) => {
    try {
      const res = await authFetch('/api/inventory/spend', { 
        method: 'POST', body: JSON.stringify({ color, quantity }) 
      });
      const data = await res.json();
      if (data.success) {
        setInventory(data.inventory);
        return true;
      }
    } catch(e) {
      console.error(e);
    }
    return false;
  };

  const spendPaperclips = async (amount) => {
    if (paperclips >= amount) {
      const newClips = paperclips - amount;
      setPaperclips(newClips);
      await authFetch('/api/stats', {
        method: 'PUT',
        body: JSON.stringify({ paperclips: newClips, lifetime_paperclips: lifetimePaperclips })
      });
      return true;
    }
    return false;
  };

  const addHabit = async (name, reward) => {
    const res = await authFetch('/api/habits', { method: 'POST', body: JSON.stringify({ name, reward }) });
    setHabits([...habits, await res.json()]);
  };
  
  const deleteHabit = async (id) => {
    await authFetch(`/api/habits/${id}`, { method: 'DELETE' });
    setHabits(habits.filter(h => h.id !== id));
  };

  const addJar = async (label, target, color) => {
    const res = await authFetch('/api/jars', { method: 'POST', body: JSON.stringify({ label, target, color }) });
    setJars([...jars, await res.json()]);
  };

  const deleteJar = async (id) => {
    await authFetch(`/api/jars/${id}`, { method: 'DELETE' });
    setJars(jars.filter(j => j.id !== id));
  };

  const addTier = async (label, color, probability, tier_level) => {
    const res = await authFetch('/api/tiers', { method: 'POST', body: JSON.stringify({ label, color, probability, tier_level }) });
    setTiers([...tiers, await res.json()]);
  };

  const deleteTier = async (id) => {
    await authFetch(`/api/tiers/${id}`, { method: 'DELETE' });
    setTiers(tiers.filter(t => t.id !== id));
  };

  return (
    <HabitContext.Provider value={{
      user, token, login, register, logout,
      paperclips, lifetimePaperclips, habits, jars, tiers, loading,
      spinTokens, inventory, spendSpinToken, spendInventory,
      completeHabit, spendPaperclips, addHabit, deleteHabit, addJar, deleteJar, addTier, deleteTier
    }}>
      {children}
    </HabitContext.Provider>
  );
};
