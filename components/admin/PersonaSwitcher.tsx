import React, { useState, useEffect } from 'react';

export type PersonaType = 'unregistered' | 'pending' | 'approved' | 'admin';

export interface PersonaSwitcherProps {
  onPersonaChange?: (persona: PersonaType) => void;
  className?: string;
}

export const PersonaSwitcher: React.FC<PersonaSwitcherProps> = ({ onPersonaChange, className = '' }) => {
  const [activePersona, setActivePersona] = useState<PersonaType>('admin');
  const [isVisible, setIsVisible] = useState(true);
  const [isLocalhost, setIsLocalhost] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isLocal =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === '';
      setIsLocalhost(isLocal);

      const saved = localStorage.getItem('ff_persona_override') as PersonaType | null;
      if (saved && ['unregistered', 'pending', 'approved', 'admin'].includes(saved)) {
        setActivePersona(saved);
      }
    }
  }, []);

  const selectPersona = (persona: PersonaType) => {
    setActivePersona(persona);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ff_persona_override', persona);

      if (persona === 'unregistered') {
        localStorage.removeItem('ff_token');
        localStorage.removeItem('fitfuel_user_email');
        localStorage.setItem('fitfuel_beta_demo_admin', 'false');
        (window as any).isBetaDemoAdminMode = false;
      } else if (persona === 'pending') {
        localStorage.setItem('fitfuel_user_email', 'sarah.m@fitfuel.test');
        localStorage.setItem('fitfuel_beta_demo_admin', 'false');
        (window as any).isBetaDemoAdminMode = false;
      } else if (persona === 'approved') {
        localStorage.setItem('fitfuel_user_email', 'marcus.chen@fitfuel.test');
        localStorage.setItem('fitfuel_beta_demo_admin', 'false');
        (window as any).isBetaDemoAdminMode = false;
      } else if (persona === 'admin') {
        localStorage.setItem('fitfuel_user_email', 'admin@fitfuel.app');
        localStorage.setItem('fitfuel_beta_demo_admin', 'true');
        (window as any).isBetaDemoAdminMode = true;
      }

      window.dispatchEvent(new CustomEvent('fitfuel:persona-changed', { detail: { persona } }));
      window.dispatchEvent(new CustomEvent('fitfuel:auth-changed', { detail: { persona } }));
    }

    if (onPersonaChange) onPersonaChange(persona);
  };

  if (!isLocalhost || !isVisible) return null;

  return (
    <aside
      className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 p-2 rounded-2xl bg-[#09090b]/95 backdrop-blur-md border border-zinc-700/80 shadow-2xl text-xs font-sans text-white transition-all ${className}`}
      aria-label="Localhost Persona Switcher Toolbar"
      data-testid="persona-switcher-toolbar"
    >
      <div className="flex items-center gap-1.5 px-2 py-1 bg-zinc-800/80 rounded-xl text-zinc-300 font-semibold tracking-wide">
        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
        <span className="hidden sm:inline">Test As:</span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => selectPersona('unregistered')}
          className={`px-3 py-1.5 rounded-xl font-medium transition-all min-h-[36px] flex items-center gap-1 ${
            activePersona === 'unregistered'
              ? 'bg-zinc-700 text-white font-bold shadow-sm ring-1 ring-zinc-500'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
          }`}
          data-testid="persona-unregistered"
          title="Unregistered Guest (Public Live Features Only)"
        >
          <span>👤</span>
          <span>Unregistered</span>
        </button>

        <button
          type="button"
          onClick={() => selectPersona('pending')}
          className={`px-3 py-1.5 rounded-xl font-medium transition-all min-h-[36px] flex items-center gap-1 ${
            activePersona === 'pending'
              ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/50 shadow-sm'
              : 'text-zinc-400 hover:text-amber-300 hover:bg-zinc-800/60'
          }`}
          data-testid="persona-pending"
          title="Pending Applicant (Application Under Review)"
        >
          <span>⏳</span>
          <span>Pending User</span>
        </button>

        <button
          type="button"
          onClick={() => selectPersona('approved')}
          className={`px-3 py-1.5 rounded-xl font-medium transition-all min-h-[36px] flex items-center gap-1 ${
            activePersona === 'approved'
              ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/50 shadow-sm'
              : 'text-zinc-400 hover:text-emerald-300 hover:bg-zinc-800/60'
          }`}
          data-testid="persona-approved"
          title="Approved Beta Tester (Full Feature Access)"
        >
          <span>✅</span>
          <span>Approved Beta Tester</span>
        </button>

        <button
          type="button"
          onClick={() => selectPersona('admin')}
          className={`px-3 py-1.5 rounded-xl font-medium transition-all min-h-[36px] flex items-center gap-1 ${
            activePersona === 'admin'
              ? 'bg-purple-500/20 text-purple-300 font-bold border border-purple-500/50 shadow-sm'
              : 'text-zinc-400 hover:text-purple-300 hover:bg-zinc-800/60'
          }`}
          data-testid="persona-admin"
          title="Admin Staff (Full Control Panel & One-Click Provisioning)"
        >
          <span>🛡️</span>
          <span>Admin</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setIsVisible(false)}
        className="w-7 h-7 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 flex items-center justify-center text-xs ml-1 min-h-[28px]"
        title="Minimize toolbar"
        aria-label="Dismiss Persona Switcher Toolbar"
      >
        ✕
      </button>
    </aside>
  );
};

export default PersonaSwitcher;
