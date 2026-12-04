/**
 * FitFuel Centralized Feature Catalog & Gated Beta Registry
 * Strict Three-Tier Access Separation:
 *  - 'live': Open to everyone without registration or approval.
 *  - 'beta': Visible to all, requires registered user ID approved by an Admin.
 *  - 'coming-soon': Visible to all with interactive sandboxes, requiring Admin approval for early preview testing.
 */

export type FeatureTier = "live" | "beta" | "coming-soon";

export type FeatureCategory = "workout" | "nutrition" | "membership" | "hardware" | "community";

export interface FeatureDefinition {
  id: string;
  name: string;
  tagline: string;
  category: FeatureCategory;
  description: string;
  tier: FeatureTier;
  status: "available" | "beta" | "coming-soon"; // Backwards-compatible alias for existing consumers
  badgeVariant: "available" | "beta" | "coming-soon";
  route: string;
  actionRoute: string;
  icon: string;
  technicalReason?: string;
  estimatedArrival?: string;
  maxSlots?: number;
}

export const FEATURE_REGISTRY: Record<string, FeatureDefinition> = {
  // ==========================================
  // 1. LIVE TIER (Open to All - No Auth Needed)
  // ==========================================
  workoutTracking: {
    id: "workoutTracking",
    name: "Live Workout Tracker & Logging",
    tagline: "Log sets, reps, and RPE with automated rest timers & progressive overload",
    category: "workout",
    description: "Real-time exercise logging with progressive overload metrics, PR tracking, and custom workout routines.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/workouts",
    actionRoute: "/app/workouts",
    icon: "dumbbell"
  },
  exerciseLibrary: {
    id: "exerciseLibrary",
    name: "Exercise Library & Demonstrations",
    tagline: "1,300+ animated exercise movement guides with muscle & equipment filters",
    category: "workout",
    description: "Comprehensive exercise directory featuring high-definition demonstration animations, primary/secondary muscle targets, and equipment alternatives.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/exercises",
    actionRoute: "/app/exercises",
    icon: "book-open"
  },
  startingLoad: {
    id: "startingLoad",
    name: "Starting Load & 1RM Calculator",
    tagline: "Scientific 1RM estimation & warm-up pyramid sets using Brzycki & Epley equations",
    category: "workout",
    description: "Calculates precise starting weights and ramp-up sets for Barbell Squat, Bench Press, Deadlift, and Overhead Press.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/starting-load",
    actionRoute: "/app/starting-load",
    icon: "calculator"
  },
  gymChallenges: {
    id: "gymChallenges",
    name: "Gym Challenges & Streaks",
    tagline: "30-day streak challenges and progressive consistency milestones",
    category: "workout",
    description: "Gamified workout consistency engine with milestone badges, weekly habit streaks, and goal-oriented programs.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/challenge",
    actionRoute: "/app/challenge",
    icon: "award"
  },
  foodLogging: {
    id: "foodLogging",
    name: "Daily Nutrition & Calorie Tracking",
    tagline: "Log meals, micronutrients, water intake, and daily macro targets",
    category: "nutrition",
    description: "Complete daily nutrition log tracking breakfast, lunch, dinner, snacks, and water balance with instant macro feedback.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/nutrition",
    actionRoute: "/app/nutrition",
    icon: "utensils"
  },
  macroCalculator: {
    id: "macroCalculator",
    name: "Macro & Calorie Engine",
    tagline: "Tailored TDEE and macro splits for bulking, cutting, or maintenance",
    category: "nutrition",
    description: "Scientifically calibrated macronutrient and caloric target generator based on Mifflin-St Jeor equations.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/nutrition",
    actionRoute: "/app/nutrition",
    icon: "pie-chart"
  },
  customFoods: {
    id: "customFoods",
    name: "Custom Foods & Recipe Database",
    tagline: "Create custom nutritional recipes and grocery barcode entries",
    category: "nutrition",
    description: "Save custom recipes, ingredients, and nutritional profiles directly into your local offline-first food database.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/my-foods",
    actionRoute: "/app/my-foods",
    icon: "plus-circle"
  },
  aiCoach: {
    id: "aiCoach",
    name: "FitFuel AI Coach & Assistant",
    tagline: "Interactive 24/7 fitness advice, workout generation, and form tips",
    category: "workout",
    description: "Intelligent coaching assistant powered by sports medicine models for workout modifications, plateau busting, and recovery tips.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/ai-coach",
    actionRoute: "/app/ai-coach",
    icon: "bot"
  },
  progressTracking: {
    id: "progressTracking",
    name: "Body Weight & Progress Analytics",
    tagline: "Visual volume progression, weigh-in charts, and PR badges",
    category: "workout",
    description: "Interactive time-series charts displaying body weight trends, weekly training volume, and personal record milestones.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/tracking",
    actionRoute: "/app/tracking",
    icon: "trending-up"
  },
  bodyAnalysis: {
    id: "bodyAnalysis",
    name: "3D Anthropometric Body Scan",
    tagline: "Navy tape circumferences, body fat %, and lean mass analysis",
    category: "workout",
    description: "ISO 8559-1 anatomical circumferences, Ramanujan elliptical tape model, and U.S. Navy Hodgdon-Beckett body composition calculations.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/body-analysis",
    actionRoute: "/app/body-analysis",
    icon: "user-check"
  },
  gpsActivity: {
    id: "gpsActivity",
    name: "Outdoor GPS Activity Tracker",
    tagline: "Live run/walk mapping, split pace HUD, and elevation telemetry",
    category: "workout",
    description: "Real-time outdoor GPS route mapping, live pace telemetry, and calorie expenditure calculation for runs and walks.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/activity",
    actionRoute: "/app/activity",
    icon: "map-pin"
  },
  memberPlans: {
    id: "memberPlans",
    name: "Gym Membership & Plans",
    tagline: "Personal, Pro, and Elite gym membership tier management",
    category: "membership",
    description: "Manage your gym membership subscription, billing preferences, and facility access permissions.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/profile",
    actionRoute: "/app/profile",
    icon: "credit-card"
  },
  attendanceTracking: {
    id: "attendanceTracking",
    name: "Gym Attendance & Check-in History",
    tagline: "Track gym visit consistency, check-in history, and weekly streaks",
    category: "membership",
    description: "Automated turnstile check-in logs, monthly gym attendance records, and streak consistency analytics.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/profile",
    actionRoute: "/app/profile",
    icon: "calendar-check"
  },
  qrEntry: {
    id: "qrEntry",
    name: "Contactless QR Turnstile Entry",
    tagline: "Touchless gate access via your phone screen",
    category: "membership",
    description: "Dynamic cryptographic time-based QR code for instant, badge-free gym check-in at front desk turnstiles.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/pass",
    actionRoute: "/app/pass",
    icon: "qrcode"
  },
  classBooking: {
    id: "classBooking",
    name: "Class Schedule & Booking",
    tagline: "Reserve spots in Spin, HIIT, Yoga, and CrossFit sessions",
    category: "membership",
    description: "Browse calendar schedules, view instructor bios, and reserve your spot with instant calendar sync.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/classes",
    actionRoute: "/app/classes",
    icon: "calendar"
  },
  adminPortal: {
    id: "adminPortal",
    name: "Admin Operations & Beta Approvals",
    tagline: "Front-desk turnstile monitor, user complaints, and beta entitlements",
    category: "membership",
    description: "Dedicated operations dashboard for staff to manage facility turnstiles, resolve complaints, and review beta applications.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/admin/beta-approvals",
    actionRoute: "/app/admin/beta-approvals",
    icon: "shield"
  },
  gymPlanner: {
    id: "gymPlanner",
    name: "Daily Gym Planner & Sub-Muscle Balancer",
    tagline: "Stratified round-robin muscle balancing with MET calorie burning",
    category: "workout",
    description: "Custom daily workout planner with stratified round-robin sub-muscle group balancing, number steppers, and MET calorie calculations.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/gym-planner",
    actionRoute: "/app/gym-planner",
    icon: "clipboard"
  },
  socialStoryCard: {
    id: "socialStoryCard",
    name: "Glassmorphic Social PR Story Cards",
    tagline: "1080x1920 Instagram Story and X/Twitter achievement generator",
    category: "community",
    description: "High-resolution glassmorphic PR badge and workout summary card exporter for sharing personal records on social platforms.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/social-card",
    actionRoute: "/app/social-card",
    icon: "share-2"
  },
  pwaOfflineSync: {
    id: "pwaOfflineSync",
    name: "Offline PWA & Turso Cloud Sync",
    tagline: "Zero-signal gym basement resilience with offline background queue",
    category: "hardware",
    description: "Progressive Web App engine enabling full offline logging in basements, auto-reconnecting and syncing with Turso Cloud.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/profile",
    actionRoute: "/app/profile",
    icon: "wifi-off"
  },
  hydrationTracker: {
    id: "hydrationTracker",
    name: "Interactive 12-Cup Hydration Tracker",
    tagline: "Tactile water balance tracking with persistent local synchronization",
    category: "nutrition",
    description: "Interactive 12-cup water intake manager with tactile controls, hydration milestones, and daily fluid balance calculations.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/nutrition",
    actionRoute: "/app/nutrition",
    icon: "droplet"
  },
  audioRestTimer: {
    id: "audioRestTimer",
    name: "Web Audio Cues & Rest Timer",
    tagline: "Hands-free synthesized beeps, tempo metronome, and vocal rest warnings",
    category: "workout",
    description: "Web Audio API real-time sound synthesizer providing countdown beeps, rep completion chimes, and vocal speech intervals.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/workout",
    actionRoute: "/app/workout",
    icon: "volume-2"
  },
  equipmentEngine: {
    id: "equipmentEngine",
    name: "Exercise Equipment Engine & Swaps",
    tagline: "Intelligent biomechanical movement swaps for crowded gym floors",
    category: "workout",
    description: "Dynamic alternative exercise recommender that swaps barbell, dumbbell, cable, and machine movements based on equipment availability.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/exercises",
    actionRoute: "/app/exercises",
    icon: "repeat"
  },
  rateLimitingSecurity: {
    id: "rateLimitingSecurity",
    name: "Enterprise Security & Rate Limiting",
    tagline: "In-memory sliding-window request protection and payload sanitization",
    category: "membership",
    description: "Sliding-window rate limiter protecting authentication endpoints and AI generation against abuse with strict payload filtering.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/admin",
    actionRoute: "/app/admin",
    icon: "lock"
  },
  foodScannerAi: {
    id: "foodScannerAi",
    name: "AI Food Photo & Meal Plate Vision",
    tagline: "Visual plate photo recognition for automated macronutrient auditing",
    category: "nutrition",
    description: "Multimodal food photo classification identifying portions, macro distribution, and logging items directly into nutrition logs.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/nutrition",
    actionRoute: "/app/nutrition",
    icon: "camera"
  },
  voiceCoach: {
    id: "voiceCoach",
    name: "Interactive Voice Mode & Coaching",
    tagline: "Live bidirectional voice dialogue for hands-free workout guidance",
    category: "community",
    description: "Bidirectional voice conversation engine delivering spoken coaching, encouragement, and rep counting while training.",
    tier: "live",
    status: "available",
    badgeVariant: "available",
    route: "/app/ai-coach",
    actionRoute: "/app/ai-coach",
    icon: "radio"
  },

  // ==============================================================
  // 2. BETA TIER (Gated - Requires Registered User ID + Admin Approval)
  // ==============================================================
  formCorrectionAi: {
    id: "formCorrectionAi",
    name: "AI Camera Form Checker",
    tagline: "Computer vision feedback on Squats, Deadlifts & Bench",
    category: "workout",
    description: "Pose estimation engine running locally on device to track bar path, hip depth, and back rounding.",
    tier: "beta",
    status: "beta",
    badgeVariant: "beta",
    route: "/app/form-checker",
    actionRoute: "/app/form-checker",
    icon: "camera",
    technicalReason: "Currently calibrated for Squats and Deadlifts. Bench press angle calibration is in closed beta.",
    maxSlots: 20
  },
  trainerChat: {
    id: "trainerChat",
    name: "Coach 1-on-1 Messaging & Booking",
    tagline: "Direct encrypted chat and private session bookings with personal trainers",
    category: "community",
    description: "Direct encrypted messaging, video form check submissions, and weekly check-in feedback from certified trainers.",
    tier: "beta",
    status: "beta",
    badgeVariant: "beta",
    route: "/app/messages",
    actionRoute: "/app/messages",
    icon: "message-square",
    technicalReason: "End-to-end Signal protocol encryption keys undergoing multi-device sync audit.",
    maxSlots: 25
  },
  voiceRecipeStudio: {
    id: "voiceRecipeStudio",
    name: "Voice-Dictated Recipe Studio",
    tagline: "Freeform voice-dictated recipe builder with instant macro calculations & PDF export",
    category: "nutrition",
    description: "Hands-free voice recognition parses spoken culinary instructions, extracts gram quantities, and exports branded nutrition PDFs.",
    tier: "beta",
    status: "beta",
    badgeVariant: "beta",
    route: "/app/recipe-studio",
    actionRoute: "/app/recipe-studio",
    icon: "mic",
    technicalReason: "Web Speech API microphone acoustic model undergoing accent calibration.",
    maxSlots: 30
  },
  barcodeScanner: {
    id: "barcodeScanner",
    name: "Product Barcode Scanner & Vault",
    tagline: "Camera scanner with manual barcode digit entry & OpenFoodFacts telemetry",
    category: "nutrition",
    description: "High-speed camera barcode recognizer paired with a manual 13-digit numeric fallback keypad and instant nutrition inspection.",
    tier: "beta",
    status: "beta",
    badgeVariant: "beta",
    route: "/app/barcode-scanner",
    actionRoute: "/app/barcode-scanner",
    icon: "barcode",
    technicalReason: "Barcode continuous autofocus camera stream optimized for low-light gym floors.",
    maxSlots: 30
  },

  // =========================================================================
  // 3. COMING SOON TIER (Gated Sandbox - Requires Admin Approval for Preview)
  // =========================================================================
  wearableSync: {
    id: "wearableSync",
    name: "Apple Watch & Whoop BLE Sync",
    tagline: "Real-time heart rate zone broadcast on gym cardio screens",
    category: "hardware",
    description: "Direct Bluetooth Low Energy (BLE) and HealthKit integration to stream live heart rate and recovery metrics.",
    tier: "coming-soon",
    status: "coming-soon",
    badgeVariant: "coming-soon",
    route: "/app/wearables",
    actionRoute: "/app/wearables",
    icon: "watch",
    technicalReason: "Apple HealthKit & Whoop API developer verification is currently in staging review.",
    estimatedArrival: "Q2 2026",
    maxSlots: 20
  },
  mealPlanAi: {
    id: "mealPlanAi",
    name: "AI Grocery & Meal Prep Generator",
    tagline: "Instant high-protein grocery lists matched to your macros",
    category: "nutrition",
    description: "Generates weekly meal prep recipes matching exact gram targets with 1-click Instacart grocery export.",
    tier: "coming-soon",
    status: "coming-soon",
    badgeVariant: "coming-soon",
    route: "/app/meal-prep",
    actionRoute: "/app/meal-prep",
    icon: "shopping-bag",
    technicalReason: "Local dietary constraint recommendation model undergoing accuracy verification.",
    estimatedArrival: "Q3 2026",
    maxSlots: 20
  },
  bodyScan3D: {
    id: "bodyScan3D",
    name: "3D Body Composition Mesh",
    tagline: "3D body mesh avatar and circumference calipers via mobile LiDAR",
    category: "workout",
    description: "Transforms a 10-second turntable video into a millimeter-accurate 3D body avatar with tape measurement comparisons.",
    tier: "coming-soon",
    status: "coming-soon",
    badgeVariant: "coming-soon",
    route: "/app/body-scan",
    actionRoute: "/app/body-scan",
    icon: "box",
    technicalReason: "Requires WebGPU NeRF avatar reconstruction engine currently in development.",
    estimatedArrival: "Q3 2026",
    maxSlots: 15
  },
  gymCrowdMeter: {
    id: "gymCrowdMeter",
    name: "Live Gym Occupancy Heatmap",
    tagline: "Real-time equipment occupancy heatmaps and squat rack wait times",
    category: "membership",
    description: "Privacy-preserving BLE beacon heatmaps showing current gym floor traffic and equipment availability.",
    tier: "coming-soon",
    status: "coming-soon",
    badgeVariant: "coming-soon",
    route: "/app/crowd-meter",
    actionRoute: "/app/crowd-meter",
    icon: "activity",
    technicalReason: "Hardware optical turnstile sensors are being deployed at gym locations.",
    estimatedArrival: "Q2 2026",
    maxSlots: 25
  }
};

export const CANONICAL_BETA_KEYS = [
  "formCorrectionAi",
  "trainerChat",
  "voiceRecipeStudio",
  "barcodeScanner"
] as const;

export const CANONICAL_COMING_SOON_KEYS = [
  "wearableSync",
  "mealPlanAi",
  "bodyScan3D",
  "gymCrowdMeter"
] as const;

export const CANONICAL_LIVE_KEYS = [
  "workoutTracking",
  "exerciseLibrary",
  "startingLoad",
  "gymChallenges",
  "foodLogging",
  "macroCalculator",
  "customFoods",
  "aiCoach",
  "progressTracking",
  "bodyAnalysis",
  "gpsActivity",
  "memberPlans",
  "attendanceTracking",
  "qrEntry",
  "classBooking",
  "adminPortal",
  "gymPlanner",
  "socialStoryCard",
  "pwaOfflineSync",
  "hydrationTracker",
  "audioRestTimer",
  "equipmentEngine",
  "rateLimitingSecurity",
  "foodScannerAi",
  "voiceCoach"
] as const;

export function getFeature(id: string): FeatureDefinition | undefined {
  return FEATURE_REGISTRY[id];
}

export function getFeaturesByTier(tier: FeatureTier): FeatureDefinition[] {
  return Object.values(FEATURE_REGISTRY).filter(f => f.tier === tier);
}

export function isFeatureLive(id: string): boolean {
  const f = FEATURE_REGISTRY[id];
  return f ? f.tier === "live" : false;
}
