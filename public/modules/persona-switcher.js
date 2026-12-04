/**
 * FitFuel Localhost Persona Switcher Toolbar
 * Facilitates immediate local testing between Unregistered, Pending User, Approved Beta Tester, and Admin.
 */
(function () {
  'use strict';

  function initPersonaSwitcher() {
    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '';

    const toolbar = document.getElementById('localhostPersonaToolbar');
    if (!toolbar) return;

    if (!isLocalhost) {
      toolbar.style.display = 'none';
      return;
    }

    const btnUnreg = document.getElementById('personaBtnUnregistered');
    const btnPending = document.getElementById('personaBtnPending');
    const btnApproved = document.getElementById('personaBtnApproved');
    const btnAdmin = document.getElementById('personaBtnAdmin');
    const closeBtn = document.getElementById('personaCloseBtn');

    if (closeBtn) {
      closeBtn.onclick = () => {
        toolbar.style.display = 'none';
      };
    }

    function setActiveButton(persona) {
      [btnUnreg, btnPending, btnApproved, btnAdmin].forEach(b => {
        if (!b) return;
        b.style.background = 'transparent';
        b.style.border = 'none';
      });

      if (persona === 'unregistered' && btnUnreg) {
        btnUnreg.style.background = 'rgba(63,63,70,0.8)';
        btnUnreg.style.color = '#fff';
      } else if (persona === 'pending' && btnPending) {
        btnPending.style.background = 'rgba(245,158,11,0.2)';
        btnPending.style.border = '1px solid rgba(245,158,11,0.4)';
      } else if (persona === 'approved' && btnApproved) {
        btnApproved.style.background = 'rgba(16,185,129,0.2)';
        btnApproved.style.border = '1px solid rgba(16,185,129,0.4)';
      } else if (persona === 'admin' && btnAdmin) {
        btnAdmin.style.background = 'rgba(168,85,247,0.2)';
        btnAdmin.style.border = '1px solid rgba(168,85,247,0.4)';
      }
    }

    function applyPersona(persona) {
      localStorage.setItem('ff_persona_override', persona);
      setActiveButton(persona);

      if (persona === 'unregistered') {
        localStorage.removeItem('ff_token');
        localStorage.removeItem('fitfuel_user_email');
        localStorage.setItem('fitfuel_beta_demo_admin', 'false');
        window.isBetaDemoAdminMode = false;
        const adminBtn = document.getElementById('sidebarAdminNavBtn');
        if (adminBtn) adminBtn.style.display = 'none';
      } else if (persona === 'pending') {
        localStorage.setItem('fitfuel_user_email', 'sarah.m@fitfuel.test');
        localStorage.setItem('fitfuel_beta_demo_admin', 'false');
        window.isBetaDemoAdminMode = false;
        const adminBtn = document.getElementById('sidebarAdminNavBtn');
        if (adminBtn) adminBtn.style.display = 'none';
      } else if (persona === 'approved') {
        localStorage.setItem('fitfuel_user_email', 'marcus.chen@fitfuel.test');
        localStorage.setItem('fitfuel_beta_demo_admin', 'false');
        window.isBetaDemoAdminMode = false;
        const adminBtn = document.getElementById('sidebarAdminNavBtn');
        if (adminBtn) adminBtn.style.display = 'none';
      } else if (persona === 'admin') {
        localStorage.setItem('fitfuel_user_email', 'admin@fitfuel.app');
        localStorage.setItem('fitfuel_beta_demo_admin', 'true');
        window.isBetaDemoAdminMode = true;
        const adminBtn = document.getElementById('sidebarAdminNavBtn');
        if (adminBtn) adminBtn.style.display = 'flex';
      }

      // Reload beta dashboard & feature gating states
      if (typeof window.loadClosedBetaDashboard === 'function') {
        window.loadClosedBetaDashboard().catch(() => {});
      }
      if (window.betaManager && typeof window.betaManager.fetchBetaFeatures === 'function') {
        window.betaManager.fetchBetaFeatures().catch(() => {});
      }
      window.dispatchEvent(new CustomEvent('fitfuel:persona-changed', { detail: { persona } }));
      window.dispatchEvent(new CustomEvent('fitfuel:auth-changed', { detail: { persona } }));

      if (typeof window.toast === 'function') {
        window.toast(`Switched persona to: ${persona.toUpperCase()}`);
      }
    }

    if (btnUnreg) btnUnreg.onclick = () => applyPersona('unregistered');
    if (btnPending) btnPending.onclick = () => applyPersona('pending');
    if (btnApproved) btnApproved.onclick = () => applyPersona('approved');
    if (btnAdmin) btnAdmin.onclick = () => applyPersona('admin');

    const initial = localStorage.getItem('ff_persona_override') || (
      localStorage.getItem('fitfuel_beta_demo_admin') === 'true' ? 'admin' : 'pending'
    );
    setActiveButton(initial);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPersonaSwitcher);
  } else {
    initPersonaSwitcher();
  }
})();
