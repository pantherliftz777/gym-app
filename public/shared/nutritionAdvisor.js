/**
 * FitFuel Shared Nutrition Parser & AI Increase/Decrease Portion Advisor
 * Works in both Node.js (server.js) and Browser (dashboard.html / fitfuel.js)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FitFuelNutritionAdvisor = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Per-100g reference library for smart fallback parsing & ingredient combinations
  const INGREDIENT_REF = [
    { keys: ['chicken breast', 'grilled chicken', 'tandoori chicken'], label: 'Grilled Chicken Breast', g: 150, k: 248, p: 46, c: 0, f: 5, fiber: 0, veg: false },
    { keys: ['chicken curry', 'butter chicken', 'chicken'], label: 'Chicken', g: 160, k: 265, p: 32, c: 6, f: 12, fiber: 1, veg: false },
    { keys: ['biryani'], label: 'Biryani', g: 280, k: 490, p: 24, c: 58, f: 17, fiber: 2, veg: false },
    { keys: ['egg white'], label: 'Egg Whites', g: 100, k: 52, p: 11, c: 1, f: 0, fiber: 0, veg: false },
    { keys: ['boiled egg', 'omelette', 'egg'], label: 'Whole Eggs', g: 100, k: 148, p: 13, c: 1, f: 10, fiber: 0, veg: false },
    { keys: ['paneer butter', 'paneer bhurji', 'palak paneer', 'paneer'], label: 'Paneer', g: 120, k: 300, p: 20, c: 5, f: 22, fiber: 0, veg: true },
    { keys: ['tofu'], label: 'Firm Tofu', g: 120, k: 110, p: 14, c: 3, f: 6, fiber: 1, veg: true },
    { keys: ['soya', 'soy chunk'], label: 'Soya Chunks', g: 100, k: 155, p: 25, c: 14, f: 1, fiber: 5, veg: true },
    { keys: ['salmon', 'fish'], label: 'Fish / Salmon Fillet', g: 150, k: 270, p: 33, c: 0, f: 15, fiber: 0, veg: false },
    { keys: ['whey', 'protein shake'], label: 'Whey Protein Shake', g: 300, k: 130, p: 25, c: 3, f: 2, fiber: 0, veg: true },
    { keys: ['greek yogurt', 'yogurt', 'curd', 'dahi'], label: 'Curd / Greek Yogurt', g: 150, k: 95, p: 10, c: 6, f: 3, fiber: 0, veg: true },
    { keys: ['dal makhani'], label: 'Dal Makhani', g: 160, k: 220, p: 9, c: 24, f: 10, fiber: 5, veg: true },
    { keys: ['dal', 'rajma', 'chole', 'chana', 'lentil', 'khichdi'], label: 'Dal / Lentils', g: 150, k: 160, p: 9, c: 23, f: 4, fiber: 6, veg: true },
    { keys: ['roti', 'chapati', 'paratha'], label: 'Whole Wheat Roti / Chapati', g: 70, k: 175, p: 6, c: 34, f: 2, fiber: 5, veg: true },
    { keys: ['brown rice', 'white rice', 'fried rice', 'rice', 'pulao'], label: 'Cooked Rice', g: 160, k: 208, p: 4, c: 45, f: 1, fiber: 1, veg: true },
    { keys: ['oats', 'oatmeal'], label: 'Rolled Oats', g: 60, k: 225, p: 8, c: 39, f: 4, fiber: 6, veg: true },
    { keys: ['dosa', 'idli', 'poha', 'upma'], label: 'South Indian / Poha Grain Dish', g: 160, k: 240, p: 6, c: 44, f: 5, fiber: 3, veg: true },
    { keys: ['peanut butter', 'almond', 'nuts'], label: 'Nuts / Peanut Butter', g: 30, k: 180, p: 7, c: 6, f: 15, fiber: 2, veg: true },
    { keys: ['ghee', 'butter', 'oil', 'cream', 'cheese', 'mayo'], label: 'Added Oil / Ghee / Cheese', g: 15, k: 120, p: 0, c: 0, f: 13, fiber: 0, veg: true },
    { keys: ['pizza'], label: 'Pizza Slices', g: 180, k: 450, p: 17, c: 54, f: 18, fiber: 2, veg: true },
    { keys: ['burger', 'fries'], label: 'Burger / Fast Food', g: 200, k: 460, p: 20, c: 48, f: 20, fiber: 2, veg: false },
    { keys: ['salad', 'broccoli', 'spinach', 'palak', 'sabzi', 'veg', 'cucumber'], label: 'Mixed Vegetables / Salad', g: 120, k: 55, p: 3, c: 9, f: 1, fiber: 4, veg: true },
    { keys: ['banana', 'apple', 'fruit', 'berries', 'mango'], label: 'Fresh Fruit', g: 120, k: 90, p: 1, c: 22, f: 0, fiber: 3, veg: true }
  ];

  function round1(n) {
    return Math.round(Number(n) || 0);
  }

  function parseFoodDescriptionToNutrition(description = '', explicitPortionGrams = null) {
    const rawText = String(description || '').trim();
    const lower = rawText.toLowerCase();

    if (!rawText) {
      const g = Number(explicitPortionGrams) > 0 ? Number(explicitPortionGrams) : 250;
      const ratio = g / 250;
      return {
        name: 'Balanced Meal Plate',
        detail: `${Math.round(g)}g estimated plate serving`,
        portionGrams: Math.round(g),
        calories: Math.round(420 * ratio),
        protein: Math.round(24 * ratio),
        carbs: Math.round(48 * ratio),
        fat: Math.round(14 * ratio),
        fiber: Math.round(5 * ratio),
        ingredients: ['Protein Source', 'Complex Carbs', 'Vegetables & Cooking Oil']
      };
    }

    // Split on comma, '+', 'and', 'with' to detect multi-item plates
    const chunks = lower
      .split(/[,+]|\band\b|\bwith\b/i)
      .map(s => s.trim())
      .filter(Boolean);

    let totalG = 0;
    let totalK = 0;
    let totalP = 0;
    let totalC = 0;
    let totalF = 0;
    let totalFiber = 0;
    const matchedLabels = [];
    const matchedRefKeys = new Set();

    for (const chunk of chunks) {
      let found = null;
      for (const ref of INGREDIENT_REF) {
        if (ref.keys.some(k => chunk.includes(k))) {
          found = ref;
          break;
        }
      }
      if (!found) continue;
      if (matchedRefKeys.has(found.label) && chunks.length === 1) continue;
      matchedRefKeys.add(found.label);

      // Parse explicit grams/ml or piece count inside chunk (e.g., "200g chicken" or "3 eggs" or "2 roti")
      const gramMatch = chunk.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams|ml)\b/i);
      const pieceMatch = chunk.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:x\s*)?(?:roti|chapati|egg|eggs|slice|slices|scoop|scoops|tbsp|tsp|bowl|bowls|cup|cups|pc|pcs)\b/i);

      let factor = 1;
      if (gramMatch) {
        const parsedG = parseFloat(gramMatch[1]);
        if (parsedG > 0 && found.g > 0) factor = parsedG / found.g;
      } else if (pieceMatch) {
        const count = parseFloat(pieceMatch[1]);
        if (count > 0) {
          if (found.label.includes('Roti')) factor = count / 2; // ref is 2 rotis (70g)
          else if (found.label.includes('Eggs')) factor = count / 2; // ref is 2 eggs (100g)
          else if (found.label.includes('Added Oil')) factor = count; // 1 tbsp (~15g)
          else factor = count;
        }
      }

      const itemG = Math.round(found.g * factor);
      totalG += itemG;
      totalK += found.k * factor;
      totalP += found.p * factor;
      totalC += found.c * factor;
      totalF += found.f * factor;
      totalFiber += found.fiber * factor;
      matchedLabels.push(`${found.label} (${itemG}g)`);
    }

    // Fallback if nothing matched specifically
    if (matchedLabels.length === 0) {
      const fallbackG = Number(explicitPortionGrams) > 0 ? Number(explicitPortionGrams) : 220;
      const r = fallbackG / 220;
      const cleanName = rawText.length > 48 ? rawText.slice(0, 48).trim() + '...' : rawText;
      return {
        name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
        detail: `${Math.round(fallbackG)}g estimated serving`,
        portionGrams: Math.round(fallbackG),
        calories: Math.round(360 * r),
        protein: Math.round(18 * r),
        carbs: Math.round(44 * r),
        fat: Math.round(12 * r),
        fiber: Math.round(4 * r),
        ingredients: [cleanName]
      };
    }

    if (Number(explicitPortionGrams) > 0 && totalG > 0 && chunks.length === 1 && !lower.match(/\d+\s*(?:g|gm|gms|gram|grams|ml)/i)) {
      const scale = Number(explicitPortionGrams) / totalG;
      totalG = Number(explicitPortionGrams);
      totalK *= scale;
      totalP *= scale;
      totalC *= scale;
      totalF *= scale;
      totalFiber *= scale;
    }

    const displayName = rawText.length <= 54
      ? rawText.charAt(0).toUpperCase() + rawText.slice(1)
      : matchedLabels.slice(0, 3).map(l => l.replace(/\s*\(\d+g\)$/, '')).join(' + ');

    return {
      name: displayName,
      detail: `${Math.round(totalG)}g portion · ${matchedLabels.length} detected item${matchedLabels.length > 1 ? 's' : ''}`,
      portionGrams: Math.max(10, Math.round(totalG)),
      calories: Math.max(0, round1(totalK)),
      protein: Math.max(0, round1(totalP)),
      carbs: Math.max(0, round1(totalC)),
      fat: Math.max(0, round1(totalF)),
      fiber: Math.max(0, round1(totalFiber)),
      ingredients: matchedLabels
    };
  }

  /**
   * Computes goal-aware Increase (बढ़ाएं) & Decrease (कम करें) portion advice
   * based on the food being logged + today's consumed macros + daily targets.
   */
  function computeIncreaseDecreaseGuidance(food = {}, context = {}) {
    const fName = String(food.name || 'This meal');
    const lowerName = (fName + ' ' + (Array.isArray(food.ingredients) ? food.ingredients.join(' ') : '')).toLowerCase();

    const portion = Math.max(10, Number(food.portionGrams ?? food.portion ?? 150) || 150);
    const cal = Math.max(0, Number(food.calories ?? food.k ?? 0) || 0);
    const pro = Math.max(0, Number(food.protein ?? food.p ?? 0) || 0);
    const carb = Math.max(0, Number(food.carbs ?? food.c ?? 0) || 0);
    const fat = Math.max(0, Number(food.fat ?? food.f ?? 0) || 0);

    const targets = context.dailyTargets || {};
    const goalCal = Math.max(1200, Number(targets.calories || targets.cal || 2000) || 2000);
    const goalP = Math.max(50, Number(targets.protein || targets.p || 150) || 150);
    const goalC = Math.max(50, Number(targets.carbs || targets.c || 200) || 200);
    const goalF = Math.max(30, Number(targets.fat || targets.f || 65) || 65);

    const consumed = context.consumedToday || {};
    const consCal = Math.max(0, Number(consumed.calories || consumed.k || 0) || 0);
    const consP = Math.max(0, Number(consumed.protein || consumed.p || 0) || 0);
    const consC = Math.max(0, Number(consumed.carbs || consumed.c || 0) || 0);
    const consF = Math.max(0, Number(consumed.fat || consumed.f || 0) || 0);

    const fitnessGoal = String(context.fitnessGoal || 'Maintain weight').toLowerCase();
    const isCut = fitnessGoal.includes('lose') || fitnessGoal.includes('cut') || fitnessGoal.includes('fat');
    const isBulk = fitnessGoal.includes('gain') || fitnessGoal.includes('bulk') || fitnessGoal.includes('muscle') || fitnessGoal.includes('hypertrophy');

    const mealType = String(context.meal || 'Lunch');

    const remainingBefore = {
      calories: Math.round(goalCal - consCal),
      protein: Math.round(goalP - consP),
      carbs: Math.round(goalC - consC),
      fat: Math.round(goalF - consF)
    };

    const remainingAfterMeal = {
      calories: Math.round(goalCal - (consCal + cal)),
      protein: Math.round(goalP - (consP + pro)),
      carbs: Math.round(goalC - (consC + carb)),
      fat: Math.round(goalF - (consF + fat))
    };

    const isLikelyVeg = /\b(paneer|dal|roti|chapati|tofu|soya|poha|idli|dosa|rajma|chole|oats|yogurt|curd|dahi|veg|salad|khichdi|paratha)\b/.test(lowerName)
      && !/\b(chicken|fish|salmon|egg|eggs|mutton|meat|beef|turkey|prawn|shrimp|tuna)\b/.test(lowerName);

    const proteinSourceSuggestion = isLikelyVeg
      ? 'Paneer (low-fat) / Soya Chunks / Greek Yogurt / 1 scoop Whey'
      : 'Grilled Chicken Breast / Egg Whites / Fish / Greek Yogurt';

    const increase = [];
    const decrease = [];

    let optPortion = portion;
    let optCal = cal;
    let optP = pro;
    let optC = carb;
    let optF = fat;

    const proteinCalShare = cal > 0 ? (pro * 4) / cal : 0;
    const fatCalShare = cal > 0 ? (fat * 9) / cal : 0;
    const carbCalShare = cal > 0 ? (carb * 4) / cal : 0;

    // 1. CHECK PROTEIN: Should user increase protein quantity?
    const perMealProteinTarget = Math.max(22, Math.round(goalP / 4));
    if (pro < perMealProteinTarget && (proteinCalShare < 0.25 || remainingAfterMeal.protein > 15)) {
      const proDeficit = Math.min(28, Math.max(12, perMealProteinTarget - pro));
      const addGrams = isLikelyVeg ? Math.round((proDeficit / 22) * 100) : Math.round((proDeficit / 30) * 100);
      const addedCal = Math.round(proDeficit * 4.5);
      const addedFat = isLikelyVeg ? Math.round(proDeficit * 0.15) : Math.round(proDeficit * 0.1);

      increase.push({
        item: proteinSourceSuggestion,
        deltaLabel: `+${addGrams}g (+${proDeficit}g Protein)`,
        macroImpact: `+${proDeficit}g Protein, +${addedCal} kcal`,
        reason: `Protein in this ${mealType.toLowerCase()} is only ${pro}g (${Math.round(proteinCalShare * 100)}% of calories). Increasing lean protein supports muscle recovery and hits your ${goalP}g daily target.`
      });

      optPortion += addGrams;
      optP += proDeficit;
      optCal += addedCal;
      optF += addedFat;
    }

    // 2. CHECK FATS / COOKING OIL: Should user decrease fats/oil?
    const highFatPerMeal = isCut ? 16 : 22;
    if (fat > highFatPerMeal || fatCalShare > 0.36 || remainingAfterMeal.fat < -5) {
      const excessFat = Math.max(8, Math.min(Math.round(fat * 0.45), fat - 10));
      const oilGramsToCut = Math.max(8, Math.round(excessFat * 1.1));
      const savedKcal = Math.round(excessFat * 9);

      const fatSourceLabel = lowerName.includes('paneer')
        ? 'Cooking Oil / Ghee / Butter & Full-Fat Gravy'
        : lowerName.includes('biryani') || lowerName.includes('curry')
          ? 'Added Ghee / Oil / Heavy Gravy'
          : 'Oil / Butter / Cream / Creamy Dressing';

      decrease.push({
        item: fatSourceLabel,
        deltaLabel: `-${oilGramsToCut}g (~${Math.max(1, Math.round(oilGramsToCut / 12))} tbsp less)`,
        macroImpact: `-${excessFat}g Fat, -${savedKcal} kcal`,
        reason: `Fat is ${fat}g (${Math.round(fatCalShare * 100)}% of meal energy). Cutting cooking oil/butter keeps fats within your ${goalF}g daily limit without losing volume.`
      });

      optF = Math.max(1, optF - excessFat);
      optCal = Math.max(40, optCal - savedKcal);
      optPortion = Math.max(20, optPortion - oilGramsToCut);
    }

    // 3. CHECK CARBS & CALORIE BUDGET: Decrease excess carbs on cut/over-budget, or increase clean carbs on bulk
    const overCalBudget = remainingAfterMeal.calories < 0 || cal > Math.round(goalCal * 0.42);
    if ((isCut && carb > 45) || remainingAfterMeal.carbs < -10 || (overCalBudget && carb > 35)) {
      const cutCarbs = Math.max(15, Math.min(Math.round(carb * 0.35), carb - 18));
      const riceOrRotiGrams = Math.round(cutCarbs * 3.5);
      const savedCarbKcal = Math.round(cutCarbs * 4);

      const carbLabel = lowerName.includes('roti') || lowerName.includes('chapati')
        ? 'Roti / Chapati / Paratha Portion'
        : lowerName.includes('rice') || lowerName.includes('biryani')
          ? 'White Rice / Refined Grain Base'
          : 'Refined Carbs / Sugar / Starch';

      decrease.push({
        item: carbLabel,
        deltaLabel: `-${riceOrRotiGrams}g (-${cutCarbs}g Carbs)`,
        macroImpact: `-${cutCarbs}g Carbs, -${savedCarbKcal} kcal`,
        reason: remainingAfterMeal.calories < 0
          ? `This meal puts you ${Math.abs(remainingAfterMeal.calories)} kcal over today's ${goalCal} kcal target. Trimming simple carbs brings calories back on track.`
          : `Reducing dense carb portions lowers glycemic load while preserving satiety alongside protein & greens.`
      });

      optC = Math.max(0, optC - cutCarbs);
      optCal = Math.max(40, optCal - savedCarbKcal);
      optPortion = Math.max(20, optPortion - riceOrRotiGrams);
    } else if (isBulk && remainingAfterMeal.calories > 350 && carb < 40 && cal < 550) {
      const addCarbs = 28;
      const addCarbGrams = 95;
      const addCarbKcal = 115;

      increase.push({
        item: 'Complex Carbs (Oats / Brown Rice / Sweet Potato / Banana)',
        deltaLabel: `+${addCarbGrams}g (+${addCarbs}g Carbs)`,
        macroImpact: `+${addCarbs}g Carbs, +${addCarbKcal} kcal`,
        reason: `You are targeting Muscle Gain and still have ${remainingAfterMeal.calories} kcal remaining today. Extra complex carbs boost training glycogen.`
      });

      optC += addCarbs;
      optCal += addCarbKcal;
      optPortion += addCarbGrams;
    }

    // 4. CHECK FIBER / VEGETABLES: Suggest green vegetables for volume & micronutrients if missing
    const hasVeggies = /\b(salad|broccoli|spinach|palak|sabzi|veg|veggie|vegetable|cucumber|okra|bhindi|greens|beans)\b/.test(lowerName);
    if (!hasVeggies) {
      increase.push({
        item: 'Fibrous Greens / Salad (Cucumber, Broccoli, Spinach)',
        deltaLabel: '+90g (+3.5g Fiber)',
        macroImpact: '+28 kcal, +5g Carbs, +3.5g Fiber',
        reason: 'Adds high-volume fullness, potassium, and digestive fiber with minimal calories so you stay satisfied longer.'
      });
      optPortion += 90;
      optCal += 28;
      optC += 5;
    }

    // 5. Fallback if balanced meal needed zero cuts or zero increases
    if (increase.length === 0) {
      increase.push({
        item: 'Hydration & Electrolytes (Water / Lemon Chaas)',
        deltaLabel: '+300ml with meal',
        macroImpact: '0 kcal (Optimal digestion)',
        reason: `Your protein (${pro}g) and food volume are already well dialed in for your ${goalP}g daily protein goal.`
      });
    }
    if (decrease.length === 0) {
      decrease.push({
        item: 'No Reduction Needed',
        deltaLabel: 'Portion on target',
        macroImpact: 'Within calorie & fat budget',
        reason: `Fats (${fat}g) and total energy (${cal} kcal) fit cleanly inside today's remaining budget (${Math.max(0, remainingAfterMeal.calories)} kcal left).`
      });
    }

    // Determine Verdict
    let verdict = 'Well Balanced';
    if (remainingAfterMeal.calories < -50) {
      verdict = 'Over Daily Calorie Target';
    } else if (pro < perMealProteinTarget && proteinCalShare < 0.22) {
      verdict = 'Needs More Protein';
    } else if (fatCalShare > 0.38 || fat > 24) {
      verdict = 'High Fat / Oil Density';
    } else if (carbCalShare > 0.62 && carb > 55) {
      verdict = 'High Carb Load';
    }

    const optimizedFood = {
      portionGrams: Math.max(20, Math.round(optPortion)),
      calories: Math.max(0, Math.round(optCal)),
      protein: Math.max(0, Math.round(optP)),
      carbs: Math.max(0, Math.round(optC)),
      fat: Math.max(0, Math.round(optF))
    };

    const remainingAfterOptimized = {
      calories: Math.round(goalCal - (consCal + optimizedFood.calories)),
      protein: Math.round(goalP - (consP + optimizedFood.protein)),
      carbs: Math.round(goalC - (consC + optimizedFood.carbs)),
      fat: Math.round(goalF - (consF + optimizedFood.fat))
    };

    const topInc = increase[0];
    const topDec = decrease[0];
    const summary = topDec && topDec.item !== 'No Reduction Needed'
      ? `Verdict: ${verdict}. Increase ${topInc.item} (${topInc.deltaLabel}) and decrease ${topDec.item} (${topDec.deltaLabel}) to match your ${Math.round(goalCal)} kcal / ${Math.round(goalP)}g protein target.`
      : `Verdict: ${verdict}. Keep fats/carbs as logged and add ${topInc.item} (${topInc.deltaLabel}) for ideal macro balance.`;

    return {
      verdict,
      summary,
      increase,
      decrease,
      optimizedFood,
      remainingBefore,
      remainingAfterMeal,
      remainingAfterOptimized
    };
  }

  return {
    INGREDIENT_REF,
    parseFoodDescriptionToNutrition,
    computeIncreaseDecreaseGuidance
  };
}));
