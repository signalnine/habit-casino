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
  const [categories, setCategories] = useState([]);
  const [activity, setActivity] = useState([]);
  const [pendingMultiplier, setPendingMultiplier] = useState(1);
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
    setCategories([]);
    setSpinTokens([]);
    setActivity([]);
    setPendingMultiplier(1);
  };

  const [spinTokens, setSpinTokens] = useState([]);

  const fetchActivity = async () => {
    try {
      const res = await authFetch('/api/activity?limit=200');
      setActivity(await res.json());
    } catch (e) {
      console.error("Failed to fetch activity", e);
    }
  };

  const fetchData = async () => {
    try {
      const [statsRes, habitsRes, jarsRes, tiersRes, catsRes, tokensRes, actRes] = await Promise.all([
        authFetch('/api/stats'), authFetch('/api/habits'), authFetch('/api/jars'), authFetch('/api/tiers'), authFetch('/api/categories'), authFetch('/api/spin_tokens'), authFetch('/api/activity?limit=200')
      ]);
      const stats = await statsRes.json();
      setPaperclips(stats.paperclips || 0);
      setLifetimePaperclips(stats.lifetime_paperclips || 0);
      setPendingMultiplier(stats.pending_multiplier ?? 1);
      setHabits(await habitsRes.json());
      setJars(await jarsRes.json());
      setTiers(await tiersRes.json());
      setCategories(await catsRes.json());
      setSpinTokens(await tokensRes.json());
      setActivity(await actRes.json());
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
        setSpinTokens(data.tokens);
        fetchActivity();
      }
    } catch (e) {
      console.error("Failed to complete habit on server", e);
    }
  };

  const addHabit = async (name, base_value = 5) => {
    const res = await authFetch('/api/habits', { method: 'POST', body: JSON.stringify({ name, base_value }) });
    setHabits([...habits, await res.json()]);
  };

  const updateHabit = async (id, name, base_value) => {
    await authFetch(`/api/habits/${id}`, { method: 'PUT', body: JSON.stringify({ name, base_value }) });
    setHabits(habits.map(h => h.id === id ? { ...h, name, base_value } : h));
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

  const redeemJar = async (id) => {
    const res = await authFetch(`/api/jars/${id}/redeem`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Redeem failed');
    setPaperclips(data.stats.paperclips);
    fetchActivity();
    return data.jar;
  };

  const updateTierMultiplier = async (id, coin_multiplier) => {
    await authFetch(`/api/tiers/${id}`, { method: 'PUT', body: JSON.stringify({ coin_multiplier }) });
    setTiers(tiers.map(t => t.id === id ? { ...t, coin_multiplier } : t));
  };

  const addCategory = async (name, t1_label, t2_label, t3_label) => {
    const res = await authFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name, t1_label, t2_label, t3_label })
    });
    const cat = await res.json();
    setCategories([...categories, cat]);
    return cat;
  };

  const updateCategory = async (id, name, t1_label, t2_label, t3_label) => {
    await authFetch(`/api/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, t1_label, t2_label, t3_label })
    });
    setCategories(categories.map(c => c.id === id ? { ...c, name, t1_label, t2_label, t3_label } : c));
  };

  const deleteCategory = async (id) => {
    await authFetch(`/api/categories/${id}`, { method: 'DELETE' });
    setCategories(categories.filter(c => c.id !== id));
  };

  // Cash out a token at the guaranteed Tier-1 rate instead of spinning.
  const redeemToken = async (token_id) => {
    const res = await authFetch('/api/spins/redeem', {
      method: 'POST',
      body: JSON.stringify({ token_id })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Redeem failed');
    setPaperclips(data.stats.paperclips);
    setLifetimePaperclips(data.stats.lifetime_paperclips);
    setSpinTokens(data.tokens);
    fetchActivity();
    return data;
  };

  const redeemAllTokens = async () => {
    const res = await authFetch('/api/spins/redeem_all', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Redeem failed');
    setPaperclips(data.stats.paperclips);
    setLifetimePaperclips(data.stats.lifetime_paperclips);
    setSpinTokens(data.tokens);
    fetchActivity();
    return data;
  };

  // The server rolls the winning slice and tracks the bonus carry; we just
  // send the token + chosen category and reflect the authoritative result.
  const playSpin = async (token_id, category_id) => {
    const res = await authFetch('/api/spins/play', {
      method: 'POST',
      body: JSON.stringify({ token_id, category_id })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Spin failed');
    setPaperclips(data.stats.paperclips);
    setLifetimePaperclips(data.stats.lifetime_paperclips);
    setPendingMultiplier(data.pending_multiplier ?? 1);
    setSpinTokens(data.tokens);
    fetchActivity();
    return data;
  };

  return (
    <HabitContext.Provider value={{
      user, token, login, register, logout,
      paperclips, lifetimePaperclips, habits, jars, tiers, categories, loading,
      spinTokens, activity, pendingMultiplier,
      completeHabit, addHabit, updateHabit, deleteHabit, addJar, deleteJar, redeemJar,
      updateTierMultiplier,
      addCategory, updateCategory, deleteCategory, playSpin,
      redeemToken, redeemAllTokens
    }}>
      {children}
    </HabitContext.Provider>
  );
};
