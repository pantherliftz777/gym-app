import React, { useState, useEffect } from 'react';
import { PersonaSwitcher } from '../../../components/admin/PersonaSwitcher';

export interface ApplicantRecord {
  id: string;
  userId: string;
  applicantName?: string;
  email?: string;
  featureId: string;
  featureName?: string;
  deviceInfo: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  appliedAt: string;
  approvedAt?: string | null;
  approvedBy?: string | null;
}

export interface AdminStats {
  totalApplicants: number;
  pendingRequests: number;
  activeApprovedTesters: number;
  totalBetaFeatures: number;
}

export const AdminBetaApprovalsPage: React.FC = () => {
  const [stats, setStats] = useState<AdminStats>({
    totalApplicants: 0,
    pendingRequests: 0,
    activeApprovedTesters: 0,
    totalBetaFeatures: 7
  });
  const [applicants, setApplicants] = useState<ApplicantRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadFeedback = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('ff_token') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-demo-admin': '1'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/admin/beta/feedback', { headers });
      if (res.ok) {
        const data = await res.json();
        setFeedbackList(data.feedback || data.items || []);
      }
    } catch (e: any) {
      console.warn('Failed to load feedback:', e.message);
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('ff_token') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-demo-admin': '1'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/admin/beta/list?demo=1', { headers });
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats || {
          totalApplicants: 0,
          pendingRequests: 0,
          activeApprovedTesters: 0,
          totalBetaFeatures: 7
        });
        setApplicants(data.applications || data.entitlements || []);
      } else {
        showToast('Error loading beta applications. Check admin permissions.');
      }
    } catch (e: any) {
      showToast('Network error loading data: ' + e.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handlePersona = () => loadData();
    if (typeof window !== 'undefined') {
      window.addEventListener('fitfuel:persona-changed', handlePersona);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('fitfuel:persona-changed', handlePersona);
      }
    };
  }, []);

  const handleApprove = async (id: string, name?: string) => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('ff_token') : null;
      const res = await fetch('/api/admin/beta/approve?demo=1', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ id })
      });
      const data = await res.json();
      if (data.ok) {
        showToast(`Approved access for ${name || id}`);
        await loadData();
      } else {
        showToast(data.error || 'Failed to approve application.');
      }
    } catch (e: any) {
      showToast('Network error approving entitlement: ' + e.message);
    }
  };

  const handleRejectOrRevoke = async (id: string, currentStatus: string, name?: string) => {
    const action = currentStatus === 'approved' ? 'revoked' : 'rejected';
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('ff_token') : null;
      const res = await fetch('/api/admin/beta/reject?demo=1', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ id, status: action })
      });
      const data = await res.json();
      if (data.ok) {
        showToast(`Access ${action} for ${name || id}`);
        await loadData();
      } else {
        showToast(data.error || 'Failed to update status.');
      }
    } catch (e: any) {
      showToast('Network error updating entitlement: ' + e.message);
    }
  };

  const filteredApplicants = applicants.filter((app) => {
    if (filterStatus !== 'all' && app.status !== filterStatus) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const name = (app.applicantName || '').toLowerCase();
      const email = (app.email || app.userId || '').toLowerCase();
      const feat = (app.featureName || app.featureId || '').toLowerCase();
      const dev = (app.deviceInfo || '').toLowerCase();
      return name.includes(q) || email.includes(q) || feat.includes(q) || dev.includes(q);
    }
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Approved
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/50 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Pending Review
          </span>
        );
      case 'rejected':
      case 'revoked':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-500/20 text-red-300 border border-red-500/40">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
            {status === 'revoked' ? 'Revoked' : 'Rejected'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-zinc-800 text-zinc-300 border border-zinc-700">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] font-sans p-4 sm:p-8 pb-24 selection:bg-purple-500/30">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 p-4 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl text-white text-sm flex items-center gap-3 animate-fadeIn">
          <span>🔔</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <header className="max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/40">
              Operations Control
            </span>
            <span className="text-zinc-500">•</span>
            <span className="text-xs text-zinc-400 font-mono">FitFuel Engine v8.2</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>🛡️</span> Beta Entitlements &amp; Approval Engine
          </h1>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Audit applicant hardware telemetry, manage beta quotas, and instantly grant or revoke device entitlements.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-sm font-semibold transition-all flex items-center gap-2 min-h-[44px]"
          >
            <span>🔄</span>
            <span>{isLoading ? 'Refreshing...' : 'Refresh Queue'}</span>
          </button>
          <a
            href="/"
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-bold shadow-md transition-all flex items-center gap-1.5 min-h-[44px]"
          >
            <span>←</span>
            <span>Back to App</span>
          </a>
        </div>
      </header>

      <main className="max-w-7xl mx-auto space-y-8">
        {/* Section 5 Mandate: Metrics Bar */}
        <section aria-label="Beta Overview Metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800 shadow-lg">
            <div className="flex items-center justify-between text-zinc-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <span>Total Applicants</span>
              <span className="text-base">👥</span>
            </div>
            <div className="text-3xl font-black text-white" data-testid="metric-total-applicants">
              {stats.totalApplicants}
            </div>
            <p className="text-xs text-zinc-400 mt-1">Across all closed beta waves</p>
          </div>

          <div className="p-5 rounded-2xl bg-amber-950/20 border border-amber-500/30 shadow-lg">
            <div className="flex items-center justify-between text-amber-300 text-xs font-semibold uppercase tracking-wider mb-2">
              <span>Pending Requests</span>
              <span className="text-base">⏳</span>
            </div>
            <div className="text-3xl font-black text-amber-300" data-testid="metric-pending-requests">
              {stats.pendingRequests}
            </div>
            <p className="text-xs text-amber-300/80 mt-1">Awaiting staff review</p>
          </div>

          <div className="p-5 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 shadow-lg">
            <div className="flex items-center justify-between text-emerald-300 text-xs font-semibold uppercase tracking-wider mb-2">
              <span>Active Approved Testers</span>
              <span className="text-base">✅</span>
            </div>
            <div className="text-3xl font-black text-emerald-300" data-testid="metric-active-testers">
              {stats.activeApprovedTesters}
            </div>
            <p className="text-xs text-emerald-300/80 mt-1">Provisioned with full telemetry</p>
          </div>

          <div className="p-5 rounded-2xl bg-purple-950/20 border border-purple-500/30 shadow-lg">
            <div className="flex items-center justify-between text-purple-300 text-xs font-semibold uppercase tracking-wider mb-2">
              <span>Total Beta Features</span>
              <span className="text-base">⚡</span>
            </div>
            <div className="text-3xl font-black text-purple-300" data-testid="metric-total-features">
              {stats.totalBetaFeatures}
            </div>
            <p className="text-xs text-purple-300/80 mt-1">Gated beta &amp; sandbox modules</p>
          </div>
        </section>

        {/* Filters & Search Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs text-zinc-400 font-semibold px-2">Status:</span>
            {['all', 'pending', 'approved', 'rejected', 'feedback'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setFilterStatus(s);
                  if (s === 'feedback' && !feedbackList.length) {
                    loadFeedback();
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all min-h-[36px] ${
                  filterStatus === s
                    ? 'bg-purple-500 text-white shadow-md'
                    : 'bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700'
                }`}
              >
                {s === 'all' ? 'All Applicants' : s === 'feedback' ? '💬 Tester Reviews' : s}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, device..."
              className="w-full px-3.5 py-2 pl-9 rounded-xl bg-zinc-950 border border-zinc-700 text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-purple-500 min-h-[36px]"
            />
            <span className="absolute left-3 top-2.5 text-zinc-500 text-xs">🔍</span>
          </div>
        </div>

        {filterStatus === 'feedback' ? (
          <section aria-label="Beta Tester Reviews" className="space-y-4">
            {feedbackList.length === 0 ? (
              <div className="p-12 text-center text-zinc-400 bg-zinc-900/60 border border-zinc-800 rounded-2xl">
                No tester reviews submitted yet.
              </div>
            ) : (
              feedbackList.map((fb, idx) => (
                <div key={fb.id || idx} className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800 shadow-md space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <span className="text-sm font-bold text-white">⚡ {fb.feature_key}</span>
                      <span className="text-xs text-zinc-400 ml-2">by {fb.user_id || 'anonymous'}</span>
                    </div>
                    <span className="text-amber-400 font-bold text-sm">
                      {'★'.repeat(Number(fb.rating) || 5)} ({fb.rating || 5}/5)
                    </span>
                  </div>
                  {fb.pros && (
                    <div className="p-3 rounded-xl bg-emerald-950/20 border-l-4 border-emerald-500 text-xs text-emerald-200">
                      <strong className="block text-emerald-400 uppercase tracking-wider text-[10px] mb-1">Pros:</strong>
                      {fb.pros}
                    </div>
                  )}
                  {fb.cons && (
                    <div className="p-3 rounded-xl bg-amber-950/20 border-l-4 border-amber-500 text-xs text-amber-200">
                      <strong className="block text-amber-400 uppercase tracking-wider text-[10px] mb-1">Cons &amp; Improvements:</strong>
                      {fb.cons}
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        ) : (
          /* Section 5 Mandate: Interactive Approval Table */
          <section aria-label="Beta Applicants Table" className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse" data-testid="beta-approvals-table">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-900/80 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <th scope="col" className="py-3.5 px-4">Applicant Name</th>
                    <th scope="col" className="py-3.5 px-4">Email</th>
                    <th scope="col" className="py-3.5 px-4">Requested Feature</th>
                    <th scope="col" className="py-3.5 px-4">Device Details</th>
                    <th scope="col" className="py-3.5 px-4">Application Date</th>
                    <th scope="col" className="py-3.5 px-4">Status</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {isLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-zinc-400">
                        <div className="inline-flex items-center gap-2">
                          <span className="animate-spin text-lg">⏳</span> Loading applicants queue...
                        </div>
                      </td>
                    </tr>
                  ) : filteredApplicants.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-zinc-400">
                        No applications found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                  filteredApplicants.map((app) => (
                    <tr
                      key={app.id}
                      className="hover:bg-zinc-900/50 transition-colors group"
                      data-testid={`applicant-row-${app.id}`}
                    >
                      {/* 1. Applicant Name */}
                      <td className="py-4 px-4 font-bold text-white whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold text-purple-300">
                            {(app.applicantName || app.userId || 'A').slice(0, 2).toUpperCase()}
                          </div>
                          <span>{app.applicantName || app.userId}</span>
                        </div>
                      </td>

                      {/* 2. Email */}
                      <td className="py-4 px-4 text-zinc-300 font-mono text-xs whitespace-nowrap">
                        {app.email || app.userId}
                      </td>

                      {/* 3. Requested Feature */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-200">
                          <span>⚡</span>
                          <span>{app.featureName || app.featureId}</span>
                        </span>
                      </td>

                      {/* 4. Device Details */}
                      <td className="py-4 px-4 text-zinc-300 text-xs max-w-xs truncate" title={app.deviceInfo}>
                        <div className="flex items-center gap-1.5">
                          <span>📱</span>
                          <span className="truncate">{app.deviceInfo}</span>
                        </div>
                        {app.reason && (
                          <div className="text-[11px] text-zinc-400 italic truncate mt-0.5" title={app.reason}>
                            "{app.reason}"
                          </div>
                        )}
                      </td>

                      {/* 5. Application Date */}
                      <td className="py-4 px-4 text-zinc-400 text-xs whitespace-nowrap">
                        {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric'
                        }) : 'Recent'}
                      </td>

                      {/* 6. Status */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {getStatusBadge(app.status)}
                      </td>

                      {/* 7. Action Buttons */}
                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {/* Green [Approve] button: Instantly approves the user ID */}
                          {app.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleApprove(app.id, app.applicantName || app.userId)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs shadow-md transition-all active:scale-95 flex items-center gap-1 min-h-[36px]"
                              data-testid={`approve-btn-${app.id}`}
                              title="Instantly approve user entitlement"
                            >
                              <span>✓</span>
                              <span>Approve</span>
                            </button>
                          )}

                          {/* Red [Reject / Revoke] button */}
                          <button
                            type="button"
                            onClick={() => handleRejectOrRevoke(app.id, app.status, app.applicantName || app.userId)}
                            className="px-3 py-1.5 rounded-lg bg-red-950/50 hover:bg-red-900/80 text-red-300 hover:text-white border border-red-500/40 font-semibold text-xs transition-all active:scale-95 flex items-center gap-1 min-h-[36px]"
                            data-testid={`reject-btn-${app.id}`}
                            title={app.status === 'approved' ? 'Revoke entitlement' : 'Reject application'}
                          >
                            <span>✕</span>
                            <span>{app.status === 'approved' ? 'Revoke' : 'Reject'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
        )}
      </main>

      {/* Section 5 Mandate: Localhost Persona Switcher Toolbar */}
      <PersonaSwitcher />
    </div>
  );
};

export default AdminBetaApprovalsPage;
