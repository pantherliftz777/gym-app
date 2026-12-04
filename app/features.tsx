import React, { useState } from 'react';
import { GYM_FEATURES, FeatureDefinition, FeatureStatus } from '../shared/featureStatus';
import { FeaturePreviewModal } from '../components/ui/feature-preview-modal';
import { PersonaSwitcher } from '../components/admin/PersonaSwitcher';

export type TierTab = 'all' | 'live' | 'beta' | 'coming-soon';
export type CategoryTab = 'all' | 'workouts-ai' | 'nutrition' | 'gym-turnstile' | 'wearables';

export const FeaturesPage: React.FC = () => {
  const [activeTierTab, setActiveTierTab] = useState<TierTab>('all');
  const [activeCategoryTab, setActiveCategoryTab] = useState<CategoryTab>('all');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'gym'>('dark');

  // Beta application modal state
  const [applyModalFeature, setApplyModalFeature] = useState<FeatureDefinition | null>(null);
  const [deviceInput, setDeviceInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [isSubmittingApply, setIsSubmittingApply] = useState(false);
  const [applySuccessMessage, setApplySuccessMessage] = useState<string | null>(null);
  const [applyErrorMessage, setApplyErrorMessage] = useState<string | null>(null);

  const featuresList = Object.values(GYM_FEATURES);

  // Dynamic filter supporting 3-tier access separation and categories
  const filteredFeatures = featuresList.filter((f) => {
    // 1. Tier filtering
    if (activeTierTab === 'live' && f.status !== 'available') return false;
    if (activeTierTab === 'beta' && f.status !== 'beta') return false;
    if (activeTierTab === 'coming-soon' && f.status !== 'coming-soon') return false;

    // 2. Category filtering
    if (activeCategoryTab === 'all') return true;
    if (activeCategoryTab === 'workouts-ai') {
      return f.category === 'workout' || f.category === 'community';
    }
    if (activeCategoryTab === 'nutrition') {
      return f.category === 'nutrition';
    }
    if (activeCategoryTab === 'gym-turnstile') {
      return f.category === 'membership';
    }
    if (activeCategoryTab === 'wearables') {
      return f.category === 'hardware';
    }
    return true;
  });

  const openPreview = (id: string) => {
    setSelectedFeatureId(id);
    setIsModalOpen(true);
  };

  const openBetaApply = (feat: FeatureDefinition) => {
    setApplyModalFeature(feat);
    setDeviceInput('');
    setReasonInput('');
    setApplySuccessMessage(null);
    setApplyErrorMessage(null);
  };

  const handleBetaApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyModalFeature) return;
    setIsSubmittingApply(true);
    setApplyErrorMessage(null);

    try {
      const storedEmail = typeof window !== 'undefined' ? (localStorage.getItem('fitfuel_user_email') || 'athlete_member@fitfuel.test') : 'athlete_member@fitfuel.test';
      const token = typeof window !== 'undefined' ? localStorage.getItem('ff_token') : null;

      const res = await fetch('/api/beta/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          featureId: applyModalFeature.id,
          deviceInfo: deviceInput || 'iPhone 15 Pro, Android 14',
          reason: reasonInput || 'Member evaluating biometric feedback',
          userId: storedEmail
        })
      });

      const data = await res.json();
      if (data.ok) {
        setApplySuccessMessage(`Application queued! Status: pending admin review.`);
        setTimeout(() => {
          setApplyModalFeature(null);
        }, 2200);
      } else {
        setApplyErrorMessage(data.error || 'Failed to submit beta application.');
      }
    } catch (err: any) {
      setApplyErrorMessage(err.message || 'Network error submitting application.');
    } finally {
      setIsSubmittingApply(false);
    }
  };

  const getStatusBadge = (status: FeatureStatus) => {
    switch (status) {
      case 'available':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Live (Ready)
          </span>
        );
      case 'beta':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Beta
          </span>
        );
      case 'coming-soon':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            Coming Soon
          </span>
        );
    }
  };

  const getFeatureIcon = (id: string) => {
    switch (id) {
      case 'workoutTracking': return '🏋️‍♂️';
      case 'exerciseLibrary': return '📖';
      case 'startingLoad': return '🧮';
      case 'gymChallenges': return '🏆';
      case 'foodLogging': return '🍎';
      case 'macroCalculator': return '🥗';
      case 'customFoods': return '🥑';
      case 'aiCoach': return '🤖';
      case 'progressTracking': return '📈';
      case 'bodyAnalysis': return '📐';
      case 'gpsActivity': return '🗺️';
      case 'memberPlans': return '💳';
      case 'attendanceTracking': return '📋';
      case 'qrEntry': return '📱';
      case 'classBooking': return '📅';
      case 'adminPortal': return '🛡️';
      case 'gymPlanner': return '🗓️';
      case 'socialStoryCard': return '📸';
      case 'pwaOfflineSync': return '📶';
      case 'hydrationTracker': return '💧';
      case 'audioRestTimer': return '⏱️';
      case 'equipmentEngine': return '⚙️';
      case 'rateLimitingSecurity': return '🔒';
      case 'foodScannerAi': return '🔍';
      case 'voiceCoach': return '🗣️';
      case 'formCorrectionAi': return '👁️';
      case 'trainerChat': return '💬';
      case 'voiceRecipeStudio': return '🎙️';
      case 'barcodeScanner': return '📷';
      case 'wearableSync': return '⌚';
      case 'mealPlanAi': return '🍲';
      case 'bodyScan3D': return '🧬';
      case 'gymCrowdMeter': return '📊';
      default: return '⚡';
    }
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'gym' : 'dark');
  };

  return (
    <div className={`min-h-screen ${theme === 'gym' ? 'bg-[#0f172a] text-[#f8fafc]' : 'bg-[#121214] text-[#e4e4e7]'} flex flex-col font-sans transition-colors duration-300 pb-20 md:pb-8`}>
      {/* Top Header */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-zinc-950/80 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-2 group">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-400 flex items-center justify-center font-black text-zinc-950 text-lg shadow-md group-hover:scale-105 transition-transform">
                F
              </span>
              <span className="font-extrabold text-xl tracking-tight text-white">
                FitFuel <span className="text-emerald-400 font-mono text-xs px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">STATUS ENGINE</span>
              </span>
            </a>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-semibold text-zinc-300 transition-colors flex items-center gap-1.5 min-h-[44px]"
              aria-label="Toggle visual theme"
            >
              <span>⚡</span>
              <span className="hidden sm:inline">{theme === 'dark' ? 'High-Energy Theme' : 'Midnight Dark'}</span>
            </button>
            <a
              href="/"
              id="headerBackToAppBtn"
              className="py-2 px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 transition-colors flex items-center gap-1 min-h-[44px]"
            >
              <span>←</span>
              <span>Back to App</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-10 pb-8 px-4 sm:px-6 max-w-7xl mx-auto w-full text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-xs font-bold text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          Transparent Architecture • Zero Vaporware
        </div>
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white max-w-3xl mx-auto leading-tight" id="hero-main-title">
          Honest UI Capability &amp; Feature Status Engine
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto">
          Every capability is mapped to its operational reality. Test upcoming features directly in our interactive sandbox simulators before their production release.
        </p>

        {/* Status Metrics Strip */}
        <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto pt-4 text-center">
          <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800">
            <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">
              {featuresList.filter(f => f.status === 'available').length}
            </div>
            <div className="text-[11px] sm:text-xs text-zinc-400 font-medium">Live in Production</div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800">
            <div className="text-xl sm:text-2xl font-black text-amber-400 font-mono">
              {featuresList.filter(f => f.status === 'beta').length}
            </div>
            <div className="text-[11px] sm:text-xs text-zinc-400 font-medium">Public Beta</div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800">
            <div className="text-xl sm:text-2xl font-black text-sky-400 font-mono">
              {featuresList.filter(f => f.status === 'coming-soon').length}
            </div>
            <div className="text-[11px] sm:text-xs text-zinc-400 font-medium">Live Sandboxes</div>
          </div>
        </div>
      </section>

      {/* Section 6 Mandate: 3-Tier Filter Tabs: [ All | Live (Ready) | Beta | Coming Soon ] */}
      <section className="px-4 sm:px-6 max-w-7xl mx-auto w-full pt-4 space-y-3" aria-label="Feature Tiers and Categories">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-zinc-800">
          <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider px-2">Access Tier:</span>
          {[
            { id: 'all' as TierTab, label: `All (${featuresList.length})`, count: featuresList.length },
            { id: 'live' as TierTab, label: 'Live / Ready-to-Live', count: featuresList.filter(f => f.status === 'available').length },
            { id: 'beta' as TierTab, label: 'Beta Features', count: featuresList.filter(f => f.status === 'beta').length },
            { id: 'coming-soon' as TierTab, label: 'Upcoming / Coming Soon', count: featuresList.filter(f => f.status === 'coming-soon').length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTierTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center gap-2 min-h-[44px] ${
                activeTierTab === tab.id
                  ? 'bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20'
                  : 'bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
              data-testid={`tier-tab-${tab.id}`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                activeTierTab === tab.id ? 'bg-zinc-950/30 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Category Sub-Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider px-2">Category:</span>
          {[
            { id: 'all' as CategoryTab, label: 'All Categories' },
            { id: 'workouts-ai' as CategoryTab, label: 'Workouts & AI' },
            { id: 'nutrition' as CategoryTab, label: 'Nutrition' },
            { id: 'gym-turnstile' as CategoryTab, label: 'Gym & Turnstile' },
            { id: 'wearables' as CategoryTab, label: 'Wearables' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveCategoryTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all min-h-[36px] ${
                activeCategoryTab === tab.id
                  ? 'bg-zinc-700 text-white'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
              }`}
              data-tab={tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Grid of Features */}
      <main className="px-4 sm:px-6 max-w-7xl mx-auto w-full pt-8 flex-1">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredFeatures.map((feat) => {
            const isAvailable = feat.status === 'available';
            const isBeta = feat.status === 'beta';
            const isComingSoon = feat.status === 'coming-soon';

            return (
              <div
                key={feat.id}
                onClick={() => openPreview(feat.id)}
                className="group relative bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 hover:shadow-xl hover:shadow-black/40 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-3xl p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800">
                      {getFeatureIcon(feat.id)}
                    </span>
                    <div className="flex flex-col items-end gap-1">
                      {getStatusBadge(feat.status)}
                      <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-500">
                        {feat.category}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-white group-hover:text-emerald-400 transition-colors">
                      {feat.name}
                    </h3>
                    <p className="text-xs font-medium text-emerald-400/90 mt-0.5">{feat.tagline}</p>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                    {feat.description}
                  </p>

                  {feat.technicalReason && (
                    <div className="text-[11px] p-2 rounded-lg bg-zinc-950/80 border border-zinc-800 text-zinc-400 flex items-start gap-1.5">
                      <span className="text-amber-400">ℹ</span>
                      <span className="line-clamp-2">{feat.technicalReason}</span>
                    </div>
                  )}
                </div>

                {/* Section 6 Action Buttons */}
                <div className="pt-5 mt-4 border-t border-zinc-800/80 flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                  {/* Live features have an active "Open in App" button */}
                  {isAvailable && (
                    <a
                      href={feat.actionRoute || '/'}
                      className="w-full text-center py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:scale-98 transition shadow min-h-[44px] flex items-center justify-center gap-1.5"
                      data-testid={`open-app-btn-${feat.id}`}
                    >
                      Open in App →
                    </a>
                  )}

                  {/* Beta features have an "Apply for Beta" button that triggers the application workflow */}
                  {isBeta && (
                    <div className="w-full flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openBetaApply(feat);
                        }}
                        className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-zinc-950 active:scale-98 transition shadow flex items-center justify-center gap-1 min-h-[44px]"
                        data-testid={`apply-beta-btn-${feat.id}`}
                      >
                        Apply for Beta →
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openPreview(feat.id);
                        }}
                        className="py-2.5 px-3 rounded-xl text-xs font-bold bg-zinc-800 text-zinc-200 hover:bg-zinc-700 transition min-h-[44px]"
                      >
                        Inspect
                      </button>
                    </div>
                  )}

                  {/* Coming Soon features have an interactive preview button */}
                  {isComingSoon && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openPreview(feat.id);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-zinc-950 active:scale-98 transition flex items-center justify-center gap-1.5 shadow-sm min-h-[44px]"
                      data-testid={`sandbox-btn-${feat.id}`}
                    >
                      Try Interactive Sandbox ⚡
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Feature Preview Modal (Interactive Sandboxes) */}
      <FeaturePreviewModal
        featureId={selectedFeatureId}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />

      {/* Beta Application Workflow Modal */}
      {applyModalFeature && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md bg-[#18181b] border border-zinc-700 rounded-2xl p-6 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800 mb-4">
              <h4 className="text-lg font-bold text-white flex items-center gap-2">
                <span>{getFeatureIcon(applyModalFeature.id)}</span> Apply for {applyModalFeature.name}
              </h4>
              <button
                type="button"
                onClick={() => setApplyModalFeature(null)}
                className="w-8 h-8 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center text-lg min-h-[44px]"
              >
                ✕
              </button>
            </div>

            {applySuccessMessage && (
              <div className="mb-4 p-3 bg-emerald-950/80 border border-emerald-500 rounded-xl text-emerald-200 text-xs font-bold">
                ✓ {applySuccessMessage}
              </div>
            )}

            {applyErrorMessage && (
              <div className="mb-4 p-3 bg-red-950/80 border border-red-500 rounded-xl text-red-200 text-xs font-bold">
                ✕ {applyErrorMessage}
              </div>
            )}

            <form onSubmit={handleBetaApplySubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Device Hardware Model
                </label>
                <input
                  type="text"
                  required
                  value={deviceInput}
                  onChange={(e) => setDeviceInput(e.target.value)}
                  placeholder="e.g. iPhone 15 Pro, Android 14, Whoop 4.0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-amber-500 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Reason for Early Access
                </label>
                <textarea
                  rows={3}
                  required
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Tell us what exercise telemetry or macro models you will test..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setApplyModalFeature(null)}
                  className="px-4 py-2.5 rounded-xl text-zinc-400 hover:text-white text-sm font-medium min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingApply}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-zinc-950 font-bold text-sm shadow-md transition-all active:scale-95 disabled:opacity-50 min-h-[44px]"
                >
                  {isSubmittingApply ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Persona Switcher */}
      <PersonaSwitcher />
    </div>
  );
};

export default FeaturesPage;
