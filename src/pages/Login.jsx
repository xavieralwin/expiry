import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import leafIcon from '../assets/leaf-icon.png';
import { trackButtonClick } from '../lib/analytics';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    trackButtonClick('Login - Sign In Attempt');

    // Static credentials
    if (username === 'admin' && password === 'admin123') {
      localStorage.setItem('isAuthenticated', 'true');
      // Force page reload or navigation
      window.location.href = '/';
    } else {
      setError('Invalid username or password.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#060e18] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-xl overflow-hidden border border-slate-200 dark:border-slate-800">
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 p-8 text-center border-b border-cyan-500/20">
          <div className="relative inline-flex items-center justify-center p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 mb-3 shadow-md">
            <img src={leafIcon} alt="SG Tracker Logo" className="w-12 h-12 object-contain animate-leaf-sway select-none" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">SG Tracker</h2>

        </div>

        <div className="p-8 pb-10">
          <form onSubmit={handleLogin} className="space-y-5">
            {error && (
              <div className="bg-rose-500/10 text-rose-600 dark:text-rose-400 p-3.5 rounded-xl text-xs border border-rose-500/20 text-center font-semibold">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all text-sm"
                placeholder="admin"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all text-sm"
                placeholder="••••••••"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full bg-cyan-600 hover:bg-cyan-700 text-white p-3.5 rounded-xl font-bold shadow-md shadow-cyan-600/20 transition-all flex justify-center items-center mt-5 cursor-pointer text-sm"
            >
              Sign In
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
