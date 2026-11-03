import React, { useState, useEffect } from 'react';
import { FEATURE_REGISTRY, FeatureDefinition, getFeature } from '../../shared/featureRegistry';

export type GateStatus = 'loading' | 'live' | 'unauthenticated' | 'pending' | 'rejected' | 'revoked' | 'approved';

export interface FeatureGateProps {
  featureId: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  onApply?: (featureId: string) => void;
  onFeedback?: (featureId: string) => void;
  overrideStatus?: GateStatus;
  className?: string;
  showBadgeWhenApproved?: boolean;
}

export const FeatureGate: React.FC<FeatureGateProps> = ({
  featureId,
  children,
  fallback,
  onApply,
  onFeedback,
  overrideStatus,
  className = '',
  showBadgeWhenApproved = true
}) => {
  const feat: FeatureDefinition | undefined = getFeature(featureId) || (FEATURE_REGISTRY as Record<string, FeatureDefinition>)[featureId];
  const isLiveTier = feat ? feat.tier === 'live' : false;

  const [status, setStatus] = useState<GateStatus>(() => {
    if (overrideStatus) return overrideStatus;
    if (isLiveTier) return 'live';
    return 'loading';
  });

  const [emailInput, setEmailInput] = useState(() => {
    return typeof window !== 'undefined' ? (localStorage.getItem('fitfuel_user_email') || '') : '';
  });
  const [deviceInput, setDeviceInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [showApplyModal, setShowApplyModal] = useState(false);

  useEffect(() => {
    if (overrideStatus) {
      setStatus(overrideStatus);
      return;
    }
    if (isLiveTier) {
      setStatus('live');
      return;
    }

    let isMounted = true;

    async function evaluateAccess() {
      try {
        // Check local persona overrides
        const localPersona = typeof window !== 'undefined' ? localStorage.getItem('ff_persona_override') : null;
        if (localPersona === 'unregistered') {
          if (isMounted) setStatus('unauthenticated');
          return;
        }
        if (localPersona === 'pending') {
          if (isMounted) setStatus('pending');
          return;
        }
        if (localPersona === 'approved') {
          if (isMounted) setStatus('approved');
          return;
        }
        if (localPersona === 'admin') {
          if (isMounted) setStatus('approved');
          return;
        }

        const isDemoAdmin = typeof window !== 'undefined' && (
          localStorage.getItem('fitfuel_beta_demo_admin') === 'true' ||
          (window as any).isBetaDemoAdminMode === true
        );
        if (isDemoAdmin) {
          if (isMounted) setStatus('approved');
          return;
        }

        const token = typeof window !== 'undefined' ? (localStorage.getItem('ff_token') || sessionStorage.getItem('ff_token')) : null;
        const storedEmail = typeof window !== 'undefined' ? localStorage.getItem('fitfuel_user_email') : null;

        if (!token && !storedEmail) {
          if (isMounted) setStatus('unauthenticated');
          return;
        }

        // Fetch annotated status from API
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (storedEmail) headers['x-user-id'] = storedEmail;

        const res = await fetch(`/api/features/access?featureId=${encodeURIComponent(featureId)}`, { headers });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (isMounted) {
            if (res.status === 401) {
              setStatus('unauthenticated');
            } else if (errData.status === 'pending') {
              setStatus('pending');
            } else if (errData.status === 'rejected' || errData.status === 'revoked') {
              setStatus('rejected');
            } else {
              setStatus('unauthenticated');
            }
          }
          return;
        }

        const data = await res.json();
        if (isMounted) {
          if (data.canAccess) {
            setStatus('approved');
          } else if (data.status === 'pending') {
            setStatus('pending');
          } else if (data.status === 'rejected' || data.status === 'revoked') {
            setStatus('rejected');
          } else {
            setStatus('unauthenticated');
          }
        }
      } catch (e) {
        if (isMounted) {
          setStatus('unauthenticated');
        }
      }
    }

    evaluateAccess();

    const handleAuthChange = () => evaluateAccess();
    if (typeof window !== 'undefined') {
      window.addEventListener('fitfuel:auth-changed', handleAuthChange);
      window.addEventListener('fitfuel:persona-changed', handleAuthChange);
    }
    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('fitfuel:auth-changed', handleAuthChange);
        window.removeEventListener('fitfuel:persona-changed', handleAuthChange);
      }
    };
  }, [featureId, overrideStatus, isLiveTier]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsApplying(true);
    setApplyError(null);
    try {
      const finalUserId = (emailInput && emailInput.trim()) ||
        (typeof window !== 'undefined' ? localStorage.getItem('fitfuel_user_email') : null) ||
        'athlete_preview@fitfuel.test';

      if (typeof window !== 'undefined' && emailInput.trim()) {
        localStorage.setItem('fitfuel_user_email', emailInput.trim());
      }
      const token = typeof window !== 'undefined' ? localStorage.getItem('ff_token') : null;

      const res = await fetch('/api/beta/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          featureId,
          deviceInfo: deviceInput || 'iPhone 15 Pro / Android 14',
          reason: reasonInput || 'Member early access beta evaluation',
          userId: finalUserId
        })
      });

      const data = await res.json();
      if (data.ok) {
        setStatus('pending');
        setShowApplyModal(false);
        if (onApply) onApply(featureId);
      } else {
        setApplyError(data.error || 'Failed to submit beta application.');
      }
    } catch (err: any) {
      setApplyError(err.message || 'Network error while submitting application.');
    } finally {
      setIsApplying(false);
    }
  };

  const openApplyFlow = () => {
    if (onApply) {
      onApply(featureId);
    } else {
      setShowApplyModal(true);
    }
  };

  const handleFeedbackClick = () => {
    if (onFeedback) {
      onFeedback(featureId);
      return;
    }
    // Check if global feedback modal exists
    if (typeof window !== 'undefined') {
      const globalBtn = document.getElementById(`betaFeedbackFloatBtn_${featureId}`) || document.getElementById('openBetaFeedbackBtn');
      if (globalBtn) {
        globalBtn.click();
        return;
      }
      window.dispatchEvent(new CustomEvent('fitfuel:open-feedback', { detail: { featureId } }));
    }
  };

  // 1. Live Tier -> Render children immediately
  if (isLiveTier || status === 'live') {
    return <>{children}</>;
  }

  // Loading state (quick tactile skeleton)
  if (status === 'loading') {
    return (
      <div className={`p-6 rounded-2xl bg-[#18181b] border border-zinc-800 text-zinc-300 animate-pulse ${className}`}>
        <div className="h-6 w-48 bg-zinc-700/50 rounded mb-3"></div>
        <div className="h-4 w-72 bg-zinc-800 rounded mb-4"></div>
        <div className="h-10 w-36 bg-zinc-700/50 rounded"></div>
      </div>
    );
  }

  // 2. Unauthenticated State -> Informative Tactile Card with "Apply for Beta Access"
  if (status === 'unauthenticated') {
    if (fallback) return <>{fallback}</>;
    return (
      <div className={`relative overflow-hidden rounded-2xl border border-zinc-800 bg-[#131316] p-6 sm:p-8 text-zinc-100 shadow-xl transition-all ${className}`}>
        {/* Glow ambient background */}
        <div className="absolute -top-24 -right-24 w-60 h-60 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center text-2xl shadow-inner">
              {feat?.icon || '⚡'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-white tracking-tight">{feat?.name || featureId}</h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/40">
                  {feat?.tier === 'coming-soon' ? 'Coming Soon Preview' : 'Private Beta'}
                </span>
              </div>
              <p className="text-sm text-zinc-400 mt-0.5">{feat?.tagline || 'Exclusive upcoming gym capability'}</p>
            </div>
          </div>
        </div>

        <p className="text-zinc-300 text-sm leading-relaxed mb-6 max-w-2xl">
          {feat?.description || 'This capability is currently in private preview. Register your user ID or submit a beta application to unlock full telemetry, interactive controls, and biometric streaming.'}
        </p>

        {feat?.technicalReason && (
          <div className="mb-6 p-3.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-300 flex items-start gap-2.5">
            <span className="text-sky-400 font-bold text-sm">ℹ</span>
            <span><strong>Engineering Context:</strong> {feat.technicalReason}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openApplyFlow}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-[#131316] active:scale-[0.98] min-h-[44px]"
            data-testid="apply-beta-btn"
          >
            Apply for Beta Access →
          </button>
          <span className="text-xs text-zinc-400 font-medium">
            Requires Admin verification • Free for active members
          </span>
        </div>

        {/* Inline Apply Modal */}
        {showApplyModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-md bg-[#18181b] border border-zinc-700 rounded-2xl p-6 shadow-2xl text-left">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800 mb-4">
                <h4 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>{feat?.icon || '📝'}</span> Apply for {feat?.name || featureId}
                </h4>
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="w-8 h-8 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center text-lg min-h-[44px]"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              {applyError && (
                <div className="mb-4 p-3 bg-red-950/60 border border-red-500/60 rounded-xl text-red-200 text-xs">
                  {applyError}
                </div>
              )}

              <form onSubmit={handleApplySubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Your Registered Email or Athlete ID
                  </label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="athlete@fitfuel.test"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-emerald-500 min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Testing Device Model (e.g., iPhone 15 Pro, Pixel 8)
                  </label>
                  <input
                    type="text"
                    required
                    value={deviceInput}
                    onChange={(e) => setDeviceInput(e.target.value)}
                    placeholder="e.g. iPhone 15 Pro, Android 14"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-emerald-500 min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Why would you like early beta access?
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder="Briefly describe how you will evaluate this feature..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowApplyModal(false)}
                    className="px-4 py-2.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 text-sm font-medium min-h-[44px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isApplying}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm shadow-md transition-all active:scale-95 disabled:opacity-50 min-h-[44px]"
                  >
                    {isApplying ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3. Pending State -> Amber pulsing badge & informative review card
  if (status === 'pending') {
    return (
      <div className={`rounded-2xl border border-amber-500/40 bg-[#16120c] p-6 sm:p-8 text-amber-100 shadow-xl ${className}`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-amber-950/80 border border-amber-600/40 flex items-center justify-center text-2xl">
              {feat?.icon || '⏳'}
            </div>
            <div>
              <h3 className="text-xl font-bold text-white tracking-tight">{feat?.name || featureId}</h3>
              <p className="text-xs text-amber-300/80 mt-0.5">Application Submitted</p>
            </div>
          </div>

          {/* Strict WCAG 2.2 AA compliant Amber pulsing badge (ratio > 10:1 on #16120c) */}
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/50 animate-pulse shadow-sm"
            role="status"
            aria-live="polite"
          >
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            <span>⏳ Application Under Review — Admin approval in progress</span>
          </div>
        </div>

        <p className="text-amber-200/90 text-sm leading-relaxed mb-4 max-w-2xl">
          Your entitlement application for <strong>{feat?.name || featureId}</strong> has been received and queued in our operations desk. Admins review and provision batches periodically. You will receive immediate access once approved.
        </p>

        <div className="flex items-center gap-2 text-xs text-amber-300/70 font-mono">
          <span>Target slots remaining:</span>
          <span className="font-bold text-amber-200">Checking cohort queue...</span>
        </div>
      </div>
    );
  }

  // 4. Rejected / Cohort Full State -> Honest message
  if (status === 'rejected' || status === 'revoked') {
    return (
      <div className={`rounded-2xl border border-zinc-700/60 bg-[#18181b] p-6 sm:p-8 text-zinc-200 shadow-xl ${className}`}>
        <div className="flex items-center gap-3.5 mb-4">
          <div className="w-12 h-12 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-2xl text-zinc-400">
            {feat?.icon || '🔒'}
          </div>
          <div>
            <h3 className="text-xl font-bold text-white tracking-tight">{feat?.name || featureId}</h3>
            <div className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-zinc-800 text-zinc-300 border border-zinc-700">
              Cohort Capacity Reached
            </div>
          </div>
        </div>

        {/* Honest message required by mandate */}
        <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 mb-4 text-zinc-200 text-sm font-medium">
          Cohort Full — You will be notified in the next wave
        </div>

        <p className="text-zinc-400 text-xs leading-relaxed max-w-xl">
          This feature is currently operating at maximum active tester capacity for this wave. As existing testers graduate or hardware slots open, our admin queue automatically sends invites in sequence.
        </p>
      </div>
    );
  }

  // 5. Approved State -> Render real functional feature with Green Badge & Feedback Shortcut
  return (
    <div className={`relative ${className}`}>
      {showBadgeWhenApproved && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#0d1f18] border border-emerald-500/40 text-emerald-200 text-xs shadow-md">
          {/* Green Verified Beta Tester Badge (Strict WCAG 2.2 AA compliant contrast > 8:1) */}
          <div className="inline-flex items-center gap-2 font-bold tracking-wide text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm" />
            <span>✅ Verified Beta Tester</span>
            <span className="text-emerald-400/60 font-normal">| {feat?.name || featureId} Unlocked</span>
          </div>

          <button
            type="button"
            onClick={handleFeedbackClick}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 hover:text-white border border-emerald-500/40 font-semibold text-xs transition-colors flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-400 min-h-[36px]"
            data-testid="feedback-shortcut-btn"
          >
            <span>💬</span>
            <span>Give Beta Feedback</span>
          </button>
        </div>
      )}

      {/* Real, functional children container (Zero Mock Fallback!) */}
      <div className="gated-feature-content">
        {children}
      </div>
    </div>
  );
};

export default FeatureGate;
