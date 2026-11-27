import { useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from './api/client';
import AuthView from './components/AuthView';
import Dashboard from './components/Dashboard';

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    api
      .getMe()
      .then((data) => setUser(data.user))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-slate-400 text-sm">
        Loading InboxPilot...
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthSuccess={setUser} />;
  }

  return <Dashboard user={user} setUser={setUser} onLogout={handleLogout} />;
}
