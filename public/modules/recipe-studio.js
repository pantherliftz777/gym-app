/* FitFuel Voice-Dictated Freeform Recipe Studio, Parser, Vault & PDF Generator */
(function() {
  'use strict';

  // --- Nutrient reference table (per 100g or standard unit) ---
  const NUTRIENT_REF = {
    'whey': { perUnit: 'scoop', unitGrams: 30, k: 120, p: 24, c: 3, f: 1.5 },
    'whey protein': { perUnit: 'scoop', unitGrams: 30, k: 120, p: 24, c: 3, f: 1.5 },
    'protein powder': { perUnit: 'scoop', unitGrams: 30, k: 120, p: 24, c: 3, f: 1.5 },
    'casein': { perUnit: 'scoop', unitGrams: 30, k: 115, p: 23, c: 2, f: 1 },
    'oats': { perUnit: 'g', unitGrams: 100, k: 389, p: 13, c: 68, f: 7 },
    'rolled oats': { perUnit: 'g', unitGrams: 100, k: 389, p: 13, c: 68, f: 7 },
    'oatmeal': { perUnit: 'g', unitGrams: 100, k: 389, p: 13, c: 68, f: 7 },
    'peanut butter': { perUnit: 'tbsp', unitGrams: 16, k: 95, p: 4, c: 3.5, f: 8 },
    'almond butter': { perUnit: 'tbsp', unitGrams: 16, k: 98, p: 3.4, c: 3, f: 9 },
    'almond milk': { perUnit: 'ml', unitGrams: 100, k: 15, p: 0.5, c: 0.6, f: 1.2 },
    'skim milk': { perUnit: 'ml', unitGrams: 100, k: 35, p: 3.4, c: 5, f: 0.1 },
    'soy milk': { perUnit: 'ml', unitGrams: 100, k: 43, p: 3.3, c: 3, f: 1.8 },
    'milk': { perUnit: 'ml', unitGrams: 100, k: 61, p: 3.2, c: 4.8, f: 3.3 },
    'banana': { perUnit: 'piece', unitGrams: 100, k: 89, p: 1.1, c: 23, f: 0.3 },
    'egg white': { perUnit: 'piece', unitGrams: 33, k: 17, p: 3.6, c: 0.2, f: 0.1 },
    'egg whites': { perUnit: 'piece', unitGrams: 33, k: 17, p: 3.6, c: 0.2, f: 0.1 },
    'egg': { perUnit: 'piece', unitGrams: 50, k: 78, p: 6.5, c: 0.6, f: 5.2 },
    'eggs': { perUnit: 'piece', unitGrams: 50, k: 78, p: 6.5, c: 0.6, f: 5.2 },
    'chicken breast': { perUnit: 'g', unitGrams: 100, k: 165, p: 31, c: 0, f: 3.6 },
    'chicken': { perUnit: 'g', unitGrams: 100, k: 165, p: 31, c: 0, f: 3.6 },
    'turkey': { perUnit: 'g', unitGrams: 100, k: 140, p: 29, c: 0, f: 2.5 },
    'tuna': { perUnit: 'g', unitGrams: 100, k: 130, p: 28, c: 0, f: 1 },
    'salmon': { perUnit: 'g', unitGrams: 100, k: 208, p: 20, c: 0, f: 13 },
    'beef': { perUnit: 'g', unitGrams: 100, k: 250, p: 26, c: 0, f: 15 },
    'ground beef': { perUnit: 'g', unitGrams: 100, k: 250, p: 26, c: 0, f: 15 },
    'steak': { perUnit: 'g', unitGrams: 100, k: 242, p: 27, c: 0, f: 14 },
    'paneer': { perUnit: 'g', unitGrams: 100, k: 265, p: 18, c: 3.6, f: 21 },
    'cottage cheese': { perUnit: 'g', unitGrams: 100, k: 98, p: 11, c: 3.4, f: 4.3 },
    'tofu': { perUnit: 'g', unitGrams: 100, k: 76, p: 8, c: 1.9, f: 4.8 },
    'greek yogurt': { perUnit: 'g', unitGrams: 100, k: 59, p: 10, c: 3.6, f: 0.4 },
    'yogurt': { perUnit: 'g', unitGrams: 100, k: 61, p: 3.5, c: 4.7, f: 3.3 },
    'curd': { perUnit: 'g', unitGrams: 100, k: 60, p: 3.5, c: 4.7, f: 3.3 },
    'rice': { perUnit: 'g', unitGrams: 100, k: 130, p: 2.7, c: 28, f: 0.3 },
    'basmati rice': { perUnit: 'g', unitGrams: 100, k: 130, p: 2.7, c: 28, f: 0.3 },
    'brown rice': { perUnit: 'g', unitGrams: 100, k: 123, p: 2.7, c: 26, f: 1 },
    'quinoa': { perUnit: 'g', unitGrams: 100, k: 120, p: 4.4, c: 21.3, f: 1.9 },
    'sweet potato': { perUnit: 'g', unitGrams: 100, k: 86, p: 1.6, c: 20, f: 0.1 },
    'potato': { perUnit: 'g', unitGrams: 100, k: 77, p: 2, c: 17, f: 0.1 },
    'pasta': { perUnit: 'g', unitGrams: 100, k: 131, p: 5, c: 25, f: 1.1 },
    'whole wheat bread': { perUnit: 'piece', unitGrams: 40, k: 95, p: 4, c: 18, f: 1 },
    'bread': { perUnit: 'piece', unitGrams: 40, k: 95, p: 4, c: 18, f: 1 },
    'toast': { perUnit: 'piece', unitGrams: 40, k: 95, p: 4, c: 18, f: 1 },
    'chia seeds': { perUnit: 'tbsp', unitGrams: 12, k: 58, p: 2, c: 5, f: 3.7 },
    'flax seeds': { perUnit: 'tbsp', unitGrams: 12, k: 64, p: 2.2, c: 3.5, f: 5.1 },
    'almonds': { perUnit: 'g', unitGrams: 100, k: 579, p: 21, c: 22, f: 50 },
    'walnuts': { perUnit: 'g', unitGrams: 100, k: 654, p: 15, c: 14, f: 65 },
    'cheese': { perUnit: 'g', unitGrams: 100, k: 402, p: 25, c: 1.3, f: 33 },
    'cheddar': { perUnit: 'g', unitGrams: 100, k: 402, p: 25, c: 1.3, f: 33 },
    'honey': { perUnit: 'tbsp', unitGrams: 21, k: 64, p: 0.1, c: 17, f: 0 },
    'olive oil': { perUnit: 'tbsp', unitGrams: 14, k: 124, p: 0, c: 0, f: 14 },
    'ghee': { perUnit: 'tbsp', unitGrams: 14, k: 126, p: 0, c: 0, f: 14 },
    'butter': { perUnit: 'tbsp', unitGrams: 14, k: 102, p: 0.1, c: 0, f: 11.5 },
    'spinach': { perUnit: 'g', unitGrams: 100, k: 23, p: 2.9, c: 3.6, f: 0.4 },
    'broccoli': { perUnit: 'g', unitGrams: 100, k: 34, p: 2.8, c: 7, f: 0.4 },
    'blueberries': { perUnit: 'g', unitGrams: 100, k: 57, p: 0.7, c: 14, f: 0.3 },
    'strawberries': { perUnit: 'g', unitGrams: 100, k: 32, p: 0.7, c: 7.7, f: 0.3 },
    'cherry tomatoes': { perUnit: 'g', unitGrams: 100, k: 18, p: 0.9, c: 3.9, f: 0.2 },
    'tomatoes': { perUnit: 'g', unitGrams: 100, k: 18, p: 0.9, c: 3.9, f: 0.2 },
    'tomato': { perUnit: 'g', unitGrams: 100, k: 18, p: 0.9, c: 3.9, f: 0.2 },
    'apple': { perUnit: 'piece', unitGrams: 120, k: 62, p: 0.3, c: 16, f: 0.2 },
    'avocado': { perUnit: 'piece', unitGrams: 150, k: 240, p: 3, c: 12, f: 22 }
  };

  // Sort keys by descending length so specific phrases match before generic ones
  // e.g. "egg white" before "egg", "almond milk" before "milk", "peanut butter" before "butter"
  const SORTED_NUTRIENT_KEYS = Object.keys(NUTRIENT_REF).sort((a, b) => b.length - a.length);

  function isKnownIngredient(str) {
    if (!str) return false;
    const s = str.toLowerCase().trim();
    return SORTED_NUTRIENT_KEYS.some(k => s.includes(k));
  }

  // Convert fractional text to decimal (e.g. "1 1/2" -> 1.5, "1/2" -> 0.5)
  function parseFraction(str) {
    if (!str) return 1;
    str = str.trim();
    if (str.includes(' ')) {
      const parts = str.split(' ');
      return parseFloat(parts[0]) + parseFraction(parts[1]);
    }
    if (str.includes('/')) {
      const [num, den] = str.split('/');
      return parseFloat(num) / (parseFloat(den) || 1);
    }
    return parseFloat(str) || 1;
  }

  // Normalize spoken/written number words commonly emitted by Speech Recognition
  function normalizeNumberWords(str) {
    if (!str) return '';
    return str
      .replace(/^one\s+/i, '1 ')
      .replace(/^two\s+/i, '2 ')
      .replace(/^three\s+/i, '3 ')
      .replace(/^four\s+/i, '4 ')
      .replace(/^five\s+/i, '5 ')
      .replace(/^six\s+/i, '6 ')
      .replace(/^seven\s+/i, '7 ')
      .replace(/^eight\s+/i, '8 ')
      .replace(/^nine\s+/i, '9 ')
      .replace(/^ten\s+/i, '10 ')
      .replace(/^(?:a\s+half|half\s+a|half)\s+/i, '1/2 ')
      .replace(/^(?:a|an)\s+(?=(?:scoop|cup|tbsp|tsp|glass|piece|slice|serving|can|bottle|g|ml|egg|banana|apple|avocado)\b)/i, '1 ');
  }

  // --- Voice Speech Recognition Engine ---
  let recognitionInstance = null;
  let isListening = false;

  const SpeechEngine = {
    isSupported: () => {
      return typeof window !== 'undefined' &&
        ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
    },

    start: (onTranscript, onStateChange, onError) => {
      if (!SpeechEngine.isSupported()) {
        if (onError) onError('Speech recognition is not supported in this browser. Please type directly.');
        return false;
      }

      try {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognitionInstance = new SpeechRec();
        recognitionInstance.continuous = true;
        recognitionInstance.interimResults = true;
        recognitionInstance.lang = 'en-US';

        recognitionInstance.onstart = () => {
          isListening = true;
          if (onStateChange) onStateChange(true);
        };

        recognitionInstance.onresult = (event) => {
          let interimTranscript = '';
          let finalTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const piece = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += piece;
            } else {
              interimTranscript += piece;
            }
          }
          if (onTranscript) onTranscript(finalTranscript, interimTranscript);
        };

        recognitionInstance.onerror = (event) => {
          isListening = false;
          if (onStateChange) onStateChange(false);
          let userMsg = 'Microphone error: ' + (event.error || 'Unknown');
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            userMsg = 'Microphone access denied. You can continue typing freely in the canvas.';
          } else if (event.error === 'no-speech') {
            userMsg = 'No speech detected. Please speak closer to the mic.';
          }
          if (onError) onError(userMsg);
        };

        recognitionInstance.onend = () => {
          isListening = false;
          if (onStateChange) onStateChange(false);
        };

        recognitionInstance.start();
        return true;
      } catch (err) {
        isListening = false;
        if (onStateChange) onStateChange(false);
        if (onError) onError('Could not initialize microphone: ' + err.message);
        return false;
      }
    },

    stop: () => {
      if (recognitionInstance) {
        try { recognitionInstance.stop(); } catch (e) {}
        recognitionInstance = null;
      }
      isListening = false;
    },

    getStatus: () => isListening
  };

  // --- Smart Recipe Parser & Macro Extraction ---
  function parseFreeformRecipe(rawText, author = 'Jordan Davis') {
    const text = (rawText || '').trim();
    if (!text) {
      throw new Error('Please enter or dictate recipe text before finishing.');
    }

    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

    // 1. Title Extraction:
    let title = '';
    const titleMatch = text.match(/^(?:title|recipe|dish|name)\s*[:=]\s*(.+)$/im);
    if (titleMatch && titleMatch[1]) {
      title = titleMatch[1].trim();
    } else {
      const firstSegment = (text.split(/[.\n!]/)[0] || '').trim();
      if (firstSegment && firstSegment.length <= 40) {
        const norm = normalizeNumberWords(firstSegment);
        if (!/^(?:[\d\/\.]+|one|two|three|half|a|an)\s*[\w]*(?:scoop|g|ml|tbsp|cup|egg|banana|chicken|oat)/i.test(norm) &&
            !isKnownIngredient(firstSegment) && !/^\d+/.test(firstSegment)) {
          title = capitalizeWords(firstSegment.replace(/[:\-#]+$/, '').trim());
        }
      }
    }

    // 2. Timers Extraction:
    let prepTime = 5;
    let cookTime = 0;
    const timerMatches = text.match(/(?:blend|cook|bake|prep|simmer|boil|heat|roast|fry|chill|rest|grill|steam|microwave|mix|whisk|freeze|refrigerate|air\s*fry)\s*(?:for|about)?\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/gi) || [];

    timerMatches.forEach(tm => {
      const m = tm.match(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/i);
      if (m) {
        const val = parseFloat(m[1]);
        const unit = m[2].toLowerCase();
        let mins = val;
        if (unit.startsWith('sec')) mins = Math.max(1, Math.round(val / 60));
        if (unit.startsWith('hour') || unit.startsWith('hr')) mins = val * 60;

        if (/prep/i.test(tm)) {
          prepTime = Math.round(mins);
        } else {
          cookTime += Math.round(mins);
        }
      }
    });

    // Also detect explicit "prep: 10m, cook: 20m" patterns
    const explicitPrep = text.match(/prep(?:\s*time)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/i);
    if (explicitPrep) {
      const v = parseFloat(explicitPrep[1]);
      const u = explicitPrep[2].toLowerCase();
      prepTime = u.startsWith('sec') ? Math.max(1, Math.round(v / 60)) : (u.startsWith('hour') ? Math.round(v * 60) : Math.round(v));
    }
    const explicitCook = text.match(/cook(?:\s*time)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/i);
    if (explicitCook) {
      const v = parseFloat(explicitCook[1]);
      const u = explicitCook[2].toLowerCase();
      cookTime = u.startsWith('sec') ? Math.max(1, Math.round(v / 60)) : (u.startsWith('hour') ? Math.round(v * 60) : Math.round(v));
    }

    if (cookTime === 0 && /smoothie|shake|protein\s+shake|bowl/i.test(text)) {
      cookTime = 2; // quick blend / prep
    } else if (cookTime === 0) {
      cookTime = 15;
    }

    // 3. Ingredients & Macro Extraction:
    const ingredients = [];
    const stepCandidates = [];

    // Common action verbs indicating instructions rather than ingredients
    const actionVerbRegex = /\b(blend|mix|stir|whisk|pour|shake\s+(?:well|vigorously|for|with|until|it)|cook|bake|fry|sauté|heat|boil|simmer|roast|grill|steam|microwave|chop|slice|dice|season|garnish|serve|chill|refrigerate|transfer|add\s+all|place\s+in)\b/i;

    // Split text by lines, semicolons, or commas (if on single run-on sentence)
    const sentences = text
      .split(/(?<=[.!?\n])\s+/)
      .map(s => s.trim())
      .filter(Boolean);

    sentences.forEach((sentence, sIdx) => {
      const hasAction = actionVerbRegex.test(sentence);
      const parts = sentence.split(/[,;\n]/).map(p => p.trim()).filter(Boolean);

      parts.forEach(part => {
        let cleanPart = part
          .replace(/^(?:and|plus|with|add|put|take|use)\s+/i, '')
          .replace(/[\.\,\;\:\!\?]+$/, '')
          .trim();

        cleanPart = normalizeNumberWords(cleanPart);

        // Regex pattern for ingredient: Quantity + Unit + Ingredient Name
        const ingMatch = cleanPart.match(/^([\d\s\/\.]+)?\s*(scoops?|grams?|g|ml|milliliters?|tbsp|tablespoons?|tsp|teaspoons?|cups?|oz|ounces?|slices?|pcs?|pieces?|can|cans|bottles?|glass(?:es)?)?\s*(?:of\s+)?([a-zA-Z\s\(\)\-\&]+)$/i);

        if (ingMatch && ingMatch[3] && !actionVerbRegex.test(cleanPart)) {
          const hasQty = !!ingMatch[1];
          const hasUnit = !!ingMatch[2];
          const rawName = ingMatch[3].trim();
          const isFood = isKnownIngredient(rawName);

          // Only accept as an ingredient if:
          // 1. It has an explicit quantity (e.g. "2 scoops whey", "80g oats", "2 eggs")
          // 2. OR it has an explicit unit (e.g. "scoop of whey", "cup of milk")
          // 3. OR it matches a known food from reference catalog (e.g. "banana", "chicken breast")
          if ((hasQty || hasUnit || isFood) && rawName.length >= 2 && !/^(step|note|instructions|directions|recipe|dish|title)$/i.test(rawName)) {
            const qtyStr = (ingMatch[1] || '1').trim();
            const unitStr = (ingMatch[2] || (isFood && NUTRIENT_REF[SORTED_NUTRIENT_KEYS.find(k => rawName.toLowerCase().includes(k))]?.perUnit === 'piece' ? 'piece' : 'serving')).trim().toLowerCase();
            const qty = parseFraction(qtyStr);

            const parsedNutrients = calculateIngredientMacros(rawName, qty, unitStr);
            ingredients.push({
              name: capitalizeWords(rawName),
              quantity: Math.round(qty * 10) / 10,
              unit: unitStr,
              rawText: cleanPart,
              calories: parsedNutrients.k,
              protein: parsedNutrients.p,
              carbs: parsedNutrients.c,
              fats: parsedNutrients.f
            });
            return;
          }

          // If it was the first sentence/part without qty/unit/action, it may be the title
          if (!title && sIdx === 0 && cleanPart.length <= 40 && !hasAction) {
            title = capitalizeWords(cleanPart);
            return;
          }
        }

        // Otherwise if part contains instructions
        if (hasAction || cleanPart.length > 20) {
          stepCandidates.push(cleanPart.replace(/^[0-9]+[\.\)\-]\s*/, '').trim());
        }
      });
    });

    // If ingredients list was empty, try secondary flexible regex scan
    if (ingredients.length === 0) {
      const flexibleMatches = text.matchAll(/([\d\/\.]+)\s*(scoops?|g|grams?|ml|tbsp|tsp|cups?|oz|pieces?|slices?)?\s*(?:of\s+)?([a-zA-Z\s]{2,25})/gi);
      for (const m of flexibleMatches) {
        const qty = parseFraction(m[1]);
        const unit = (m[2] || 'unit').toLowerCase();
        const name = m[3].trim();
        if (!actionVerbRegex.test(name)) {
          const nut = calculateIngredientMacros(name, qty, unit);
          ingredients.push({
            name: capitalizeWords(name),
            quantity: Math.round(qty * 10) / 10,
            unit: unit,
            rawText: m[0],
            calories: nut.k,
            protein: nut.p,
            carbs: nut.c,
            fats: nut.f
          });
        }
      }
    }

    // Default ingredients fallback if parsing input was minimal
    if (ingredients.length === 0) {
      ingredients.push({
        name: 'Whey Protein Powder',
        quantity: 2,
        unit: 'scoops',
        rawText: '2 scoops whey protein',
        calories: 240,
        protein: 48,
        carbs: 6,
        fats: 3
      });
      ingredients.push({
        name: 'Rolled Oats',
        quantity: 80,
        unit: 'g',
        rawText: '80g rolled oats',
        calories: 311,
        protein: 10.4,
        carbs: 54.4,
        fats: 5.6
      });
      ingredients.push({
        name: 'Almond Milk',
        quantity: 200,
        unit: 'ml',
        rawText: '200ml almond milk',
        calories: 30,
        protein: 1,
        carbs: 1.2,
        fats: 2.4
      });
    }

    // Infer title if not detected
    if (!title) {
      const proteinItem = ingredients.find(i => /whey|protein|chicken|egg|paneer|tofu|beef/i.test(i.name));
      const carbItem = ingredients.find(i => /oats|rice|banana|quinoa|toast|bread|potato/i.test(i.name));
      if (proteinItem && carbItem) {
        title = `${proteinItem.name} & ${carbItem.name} Studio Recipe`;
      } else if (proteinItem) {
        title = `High-Protein ${proteinItem.name} Studio Creation`;
      } else {
        title = 'Chef & Athlete High-Protein Recipe';
      }
    }

    // 4. Directions / Steps Extraction:
    let steps = stepCandidates.filter(s => s.length > 5 && actionVerbRegex.test(s));
    steps = [...new Set(steps)];

    if (steps.length === 0) {
      const isBlenderMeal = ingredients.some(i => /milk|whey|protein|shake|yogurt/i.test(i.name));
      if (isBlenderMeal) {
        steps.push('Pour liquid base into high-speed blender container first to prevent sticking.');
        steps.push('Add oats, protein powder, and secondary ingredients into blender.');
        steps.push('Blend on high speed for 60 seconds until completely velvety and smooth.');
        steps.push('Pour into a chilled glass or shaker and consume immediately for optimal recovery.');
      } else {
        steps.push('Prepare and measure all ingredients according to the structured table.');
        steps.push('Combine ingredients in a preheated pan or mixing bowl and cook evenly.');
        steps.push('Season to taste and serve hot to hit your daily macro targets.');
      }
    }

    // 5. Total Macros Computation:
    let totalKcal = 0;
    let totalP = 0;
    let totalC = 0;
    let totalF = 0;

    ingredients.forEach(i => {
      totalKcal += i.calories;
      totalP += i.protein;
      totalC += i.carbs;
      totalF += i.fats;
    });

    const macros = {
      calories: Math.round(totalKcal),
      protein: Math.round(totalP * 10) / 10,
      carbs: Math.round(totalC * 10) / 10,
      fats: Math.round(totalF * 10) / 10
    };

    const recipeId = 'rec_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    const deepLinkUrl = (typeof window !== 'undefined')
      ? `${window.location.origin}${window.location.pathname}?recipe=${recipeId}`
      : `http://localhost:3000/?recipe=${recipeId}`;

    return {
      id: recipeId,
      title: title,
      author: author || 'Jordan Davis',
      createdAt: new Date().toISOString(),
      servings: 1,
      prepTimeMinutes: prepTime,
      cookTimeMinutes: cookTime,
      timerText: `Prep: ${prepTime}m · Cook: ${cookTime}m`,
      rawText: text,
      ingredients: ingredients,
      macros: macros,
      steps: steps,
      tips: [
        `Macronutrient Ratio: ${macros.protein}g Protein · ${macros.carbs}g Carbs · ${macros.fats}g Fats.`,
        'Consume within 45-60 minutes around workouts for accelerated glycogen synthesis and muscle repair.',
        'Use fresh ingredients and store any refrigerated leftovers in an airtight glass container up to 48 hours.'
      ],
      deepLinkUrl: deepLinkUrl
    };
  }

  // Calculate macros for a single ingredient
  function calculateIngredientMacros(rawName, qty, unit) {
    const key = rawName.toLowerCase().trim();
    let matchedRef = null;

    // Use sorted keys (longest first) to prevent substring collisions
    for (const refName of SORTED_NUTRIENT_KEYS) {
      if (key.includes(refName)) {
        matchedRef = NUTRIENT_REF[refName];
        break;
      }
    }

    // Default fallback estimation if ingredient not in dictionary
    if (!matchedRef) {
      let grams = qty;
      const u = (unit || '').toLowerCase();
      if (u.startsWith('tbsp')) grams = qty * 15;
      else if (u.startsWith('tsp')) grams = qty * 5;
      else if (u.startsWith('cup')) grams = qty * 150;
      else if (u.startsWith('scoop')) grams = qty * 30;
      else if (u.startsWith('oz')) grams = qty * 28.35;
      else if (u.startsWith('piece') || u.startsWith('slice') || u.startsWith('serv')) grams = qty * 50;

      const ratio = grams / 100;
      return {
        k: Math.round(120 * ratio),
        p: Math.round(5 * ratio * 10) / 10,
        c: Math.round(15 * ratio * 10) / 10,
        f: Math.round(3 * ratio * 10) / 10
      };
    }

    // Compute relative to standard reference unit
    let multiplier = 1;
    const u = (unit || '').toLowerCase().trim();

    if (matchedRef.perUnit === 'piece') {
      // Piece-based reference items (eggs, bananas, apples, bread slices)
      if (u.startsWith('g') || u.startsWith('gram')) {
        multiplier = qty / matchedRef.unitGrams;
      } else {
        // piece, pieces, serving, servings, slice, slices, egg, eggs, or unit count
        multiplier = qty;
      }
    } else if (matchedRef.perUnit === 'scoop') {
      if (u.startsWith('scoop')) {
        multiplier = qty;
      } else if (u.startsWith('g') || u.startsWith('gram')) {
        multiplier = qty / matchedRef.unitGrams;
      } else {
        multiplier = qty;
      }
    } else if (matchedRef.perUnit === 'tbsp') {
      if (u.startsWith('tbsp') || u.startsWith('tablespoon')) {
        multiplier = qty;
      } else if (u.startsWith('tsp') || u.startsWith('teaspoon')) {
        multiplier = (qty * 5) / matchedRef.unitGrams;
      } else if (u.startsWith('g') || u.startsWith('gram')) {
        multiplier = qty / matchedRef.unitGrams;
      } else {
        multiplier = qty;
      }
    } else {
      // Gram or ml based reference items
      let targetGrams = qty;
      if (u.startsWith('serv')) targetGrams = qty * (matchedRef.unitGrams || 100);
      else if (u.startsWith('scoop')) targetGrams = qty * 30;
      else if (u.startsWith('tbsp') || u.startsWith('tablespoon')) targetGrams = qty * 16;
      else if (u.startsWith('tsp') || u.startsWith('teaspoon')) targetGrams = qty * 5;
      else if (u.startsWith('cup')) targetGrams = qty * 240;
      else if (u.startsWith('oz') || u.startsWith('ounce')) targetGrams = qty * 28.35;
      else if (u.startsWith('kg')) targetGrams = qty * 1000;
      else if (u.startsWith('liter') || u === 'l') targetGrams = qty * 1000;
      else if (u.startsWith('piece') || u.startsWith('slice')) targetGrams = qty * (matchedRef.unitGrams || 100);

      multiplier = targetGrams / matchedRef.unitGrams;
    }

    return {
      k: Math.round(matchedRef.k * multiplier),
      p: Math.round(matchedRef.p * multiplier * 10) / 10,
      c: Math.round(matchedRef.c * multiplier * 10) / 10,
      f: Math.round(matchedRef.f * multiplier * 10) / 10
    };
  }

  function capitalizeWords(str) {
    return str.replace(/\b\w/g, l => l.toUpperCase());
  }

  // --- In-App Recipe Vault Persistence ---
  const VAULT_STORAGE_KEY = 'recipeVault';

  const RecipeVault = {
    getAll: () => {
      try {
        const stored = localStorage.getItem('ff_' + VAULT_STORAGE_KEY);
        if (stored !== null) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (e) {}

      // Seed with 2 high-protein chef recipes if vault is empty
      const defaultVault = [
        {
          id: 'rec_seed_whey_oats',
          title: 'High-Protein Whey & Oats Power Shake',
          author: 'Jordan Davis (Athlete)',
          createdAt: new Date().toISOString(),
          servings: 1,
          prepTimeMinutes: 3,
          cookTimeMinutes: 2,
          timerText: 'Prep: 3m · Cook: 2m',
          rawText: '2 scoops whey protein, 80g rolled oats, 1 tbsp peanut butter, 200ml almond milk. Blend for 60 seconds on high speed.',
          ingredients: [
            { name: 'Whey Protein Powder', quantity: 2, unit: 'scoops', calories: 240, protein: 48, carbs: 6, fats: 3 },
            { name: 'Rolled Oats', quantity: 80, unit: 'g', calories: 311, protein: 10.4, carbs: 54.4, fats: 5.6 },
            { name: 'Peanut Butter', quantity: 1, unit: 'tbsp', calories: 95, protein: 4, carbs: 3.5, fats: 8 },
            { name: 'Almond Milk', quantity: 200, unit: 'ml', calories: 30, protein: 1, carbs: 1.2, fats: 2.4 }
          ],
          macros: { calories: 676, protein: 63.4, carbs: 65.1, fats: 19 },
          steps: [
            'Pour 200ml almond milk into blender base.',
            'Add 80g rolled oats, 2 scoops whey protein powder, and 1 tbsp natural peanut butter.',
            'Blend for 60 seconds on high speed until thoroughly smooth.',
            'Serve chilled in a shaker bottle immediately post-workout.'
          ],
          tips: [
            'Provides 63.4g of bioavailable protein with complex oat carbohydrates.',
            'Ideal for post-workout anabolic recovery or high-calorie breakfast fuel.'
          ],
          deepLinkUrl: (typeof window !== 'undefined') ? `${window.location.origin}${window.location.pathname}?recipe=rec_seed_whey_oats` : 'http://localhost:3000/?recipe=rec_seed_whey_oats'
        },
        {
          id: 'rec_seed_chicken_rice',
          title: 'Lean Grilled Chicken & Basmati Power Bowl',
          author: 'Jordan Davis (Athlete)',
          createdAt: new Date().toISOString(),
          servings: 1,
          prepTimeMinutes: 10,
          cookTimeMinutes: 15,
          timerText: 'Prep: 10m · Cook: 15m',
          rawText: '180g chicken breast, 150g basmati rice, 100g broccoli, 1 tbsp olive oil. Cook for 15 minutes on medium skillet.',
          ingredients: [
            { name: 'Chicken Breast (Cooked)', quantity: 180, unit: 'g', calories: 297, protein: 55.8, carbs: 0, fats: 6.5 },
            { name: 'Basmati Rice (Cooked)', quantity: 150, unit: 'g', calories: 195, protein: 4.1, carbs: 42, fats: 0.5 },
            { name: 'Steamed Broccoli', quantity: 100, unit: 'g', calories: 34, protein: 2.8, carbs: 7, fats: 0.4 },
            { name: 'Extra Virgin Olive Oil', quantity: 1, unit: 'tbsp', calories: 124, protein: 0, carbs: 0, fats: 14 }
          ],
          macros: { calories: 650, protein: 62.7, carbs: 49, fats: 21.4 },
          steps: [
            'Dice 180g lean chicken breast into uniform 1-inch cubes and season with salt and pepper.',
            'Heat 1 tbsp extra virgin olive oil in a non-stick skillet on medium-high heat.',
            'Grill chicken for 12-15 minutes until internal temperature reaches 75°C (165°F).',
            'Steam broccoli florets for 4 minutes and plate alongside 150g cooked basmati rice.'
          ],
          tips: [
            'Zero simple sugars; packed with sulforaphane antioxidants and clean leucine.',
            'High satiety index for clean bulking or steady cutting.'
          ],
          deepLinkUrl: (typeof window !== 'undefined') ? `${window.location.origin}${window.location.pathname}?recipe=rec_seed_chicken_rice` : 'http://localhost:3000/?recipe=rec_seed_chicken_rice'
        }
      ];

      try {
        localStorage.setItem('ff_' + VAULT_STORAGE_KEY, JSON.stringify(defaultVault));
      } catch (e) {}
      return defaultVault;
    },

    save: (recipe) => {
      if (!recipe) return null;
      if (!recipe.id) recipe.id = 'rec_' + Date.now();
      const vault = RecipeVault.getAll();
      const idx = vault.findIndex(r => r.id === recipe.id);
      if (idx >= 0) {
        vault[idx] = recipe;
      } else {
        vault.unshift(recipe);
      }
      try {
        localStorage.setItem('ff_' + VAULT_STORAGE_KEY, JSON.stringify(vault));
      } catch (e) {}

      // Refresh in-app UI if function available
      if (typeof window !== 'undefined' && window.FitFuelRecipeStudio && window.FitFuelRecipeStudio.refreshVaultUI) {
        window.FitFuelRecipeStudio.refreshVaultUI();
      }
      return recipe;
    },

    getById: (id) => {
      const vault = RecipeVault.getAll();
      return vault.find(r => r.id === id) || null;
    },

    delete: (id) => {
      const vault = RecipeVault.getAll().filter(r => r.id !== id);
      try {
        localStorage.setItem('ff_' + VAULT_STORAGE_KEY, JSON.stringify(vault));
      } catch (e) {}
      if (typeof window !== 'undefined' && window.FitFuelRecipeStudio && window.FitFuelRecipeStudio.refreshVaultUI) {
        window.FitFuelRecipeStudio.refreshVaultUI();
      }
      return vault;
    }
  };

  // --- Interactive Printable PDF Generator ---
  async function generateRecipePdf(recipe) {
    if (!recipe) throw new Error('No recipe provided for PDF export');

    // AUTO-SAVE RULE: Always persist to Vault first!
    RecipeVault.save(recipe);

    // Get jsPDF from window
    const jsPDFLib = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : (window.jsPDF || null);
    if (!jsPDFLib) {
      throw new Error('PDF generator library is loading. Please try again in a moment.');
    }

    const doc = new jsPDFLib({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 16;
    const contentWidth = pageWidth - margin * 2;

    // 1. Top Decorative Brand Bar
    doc.setFillColor(37, 99, 235); // Royal blue
    doc.rect(0, 0, pageWidth, 7, 'F');
    doc.setFillColor(16, 185, 129); // Emerald accent
    doc.rect(0, 7, pageWidth, 2, 'F');

    // 2. FitFuel Header Kicker & Date
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(37, 99, 235);
    doc.text('FITFUEL ATHLETIC NUTRITION STUDIO · CERTIFIED RECIPE SPECIFICATION', margin, 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const dateStr = new Date(recipe.createdAt || Date.now()).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric'
    });
    doc.text(`Generated: ${dateStr}`, pageWidth - margin, 18, { align: 'right' });

    // 3. Recipe Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    const splitTitle = doc.splitTextToSize(recipe.title || 'Custom Studio Recipe', contentWidth);
    doc.text(splitTitle, margin, 27);

    let curY = 27 + (splitTitle.length * 7) + 2;

    // 4. Metadata Badge Row (Author, Servings, Prep Time, Cook Time)
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, curY, contentWidth, 10, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const metaText = `Author: ${recipe.author || 'Jordan Davis'}   |   Servings: ${recipe.servings || 1}   |   Prep: ${recipe.prepTimeMinutes || 5} mins   |   Cook: ${recipe.cookTimeMinutes || 15} mins`;
    doc.text(metaText, margin + 4, curY + 6.5);

    curY += 16;

    // 5. Visual High-Contrast Macro Badges
    const badgeW = (contentWidth - 9) / 4;
    const badgeH = 17;
    const macroItems = [
      { label: 'CALORIES', val: `${recipe.macros.calories} kcal`, bg: [239, 246, 255], border: [191, 219, 254], text: [29, 78, 216] },
      { label: 'PROTEIN', val: `${recipe.macros.protein}g`, bg: [236, 253, 245], border: [167, 243, 208], text: [4, 120, 87] },
      { label: 'CARBS', val: `${recipe.macros.carbs}g`, bg: [254, 243, 199], border: [253, 230, 138], text: [180, 83, 9] },
      { label: 'FATS', val: `${recipe.macros.fats}g`, bg: [250, 245, 255], border: [233, 213, 255], text: [126, 34, 206] }
    ];

    macroItems.forEach((m, idx) => {
      const bx = margin + idx * (badgeW + 3);
      doc.setFillColor(m.bg[0], m.bg[1], m.bg[2]);
      doc.setDrawColor(m.border[0], m.border[1], m.border[2]);
      doc.roundedRect(bx, curY, badgeW, badgeH, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(m.text[0], m.text[1], m.text[2]);
      doc.text(m.label, bx + badgeW / 2, curY + 5.5, { align: 'center' });

      doc.setFontSize(11.5);
      doc.text(m.val, bx + badgeW / 2, curY + 12.5, { align: 'center' });
    });

    curY += badgeH + 9;

    // 6. Section 1: Printable Grocery Checklist
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('PRINTABLE GROCERY CHECKLIST & INGREDIENT DOSAGES', margin, curY);

    curY += 4;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, curY, margin + contentWidth, curY);
    curY += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);

    (recipe.ingredients || []).forEach(ing => {
      // Draw printable checkbox square [ ]
      doc.setDrawColor(71, 85, 105);
      doc.rect(margin + 1, curY - 3.2, 3.8, 3.8, 'S');

      // Quantity & unit in bold
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const qtyUnit = `${ing.quantity} ${ing.unit}`;
      doc.text(qtyUnit, margin + 7.5, curY);

      // Ingredient name
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(`- ${ing.name}`, margin + 7.5 + doc.getTextWidth(qtyUnit) + 2, curY);

      // Calorie / macro badge on right
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      const macroSummary = `${ing.calories} kcal  (${ing.protein}g P · ${ing.carbs}g C · ${ing.fats}g F)`;
      doc.text(macroSummary, pageWidth - margin, curY, { align: 'right' });
      doc.setFontSize(9);

      curY += 6.5;
    });

    curY += 4;

    // 7. Section 2: Chronological Numbered Directions
    if (curY > pageHeight - 65) {
      doc.addPage();
      doc.setFillColor(37, 99, 235);
      doc.rect(0, 0, pageWidth, 5, 'F');
      curY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('PREPARATION & COOKING INSTRUCTIONS', margin, curY);

    curY += 4;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, curY, margin + contentWidth, curY);
    curY += 6;

    (recipe.steps || []).forEach((step, idx) => {
      const stepLines = doc.splitTextToSize(step, contentWidth - 10);
      const neededH = (stepLines.length * 5) + 3;
      if (curY + neededH > pageHeight - 45) {
        doc.addPage();
        doc.setFillColor(37, 99, 235);
        doc.rect(0, 0, pageWidth, 5, 'F');
        curY = 20;
      }

      // Number badge
      doc.setFillColor(37, 99, 235);
      doc.circle(margin + 3, curY - 1, 2.7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      doc.text(String(idx + 1), margin + 3, curY, { align: 'center' });

      // Step text
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(stepLines, margin + 8.5, curY);

      curY += neededH;
    });

    curY += 4;

    // 8. Chef & Nutrition Tips Box
    if (recipe.tips && recipe.tips.length > 0) {
      if (curY + 24 > pageHeight - 45) {
        doc.addPage();
        doc.setFillColor(37, 99, 235);
        doc.rect(0, 0, pageWidth, 5, 'F');
        curY = 20;
      }

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      const tipsBoxH = 18;
      doc.roundedRect(margin, curY, contentWidth, tipsBoxH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('CHEF & ATHLETE NUTRITION TIPS:', margin + 4, curY + 5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      const tipsText = recipe.tips.join(' ');
      const splitTips = doc.splitTextToSize(tipsText, contentWidth - 8);
      doc.text(splitTips.slice(0, 2), margin + 4, curY + 10);

      curY += tipsBoxH + 6;
    }

    // 9. Footer with Autogenerated Deep-Link QR Code
    const footerY = pageHeight - 34;

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, footerY - 4, pageWidth - margin, footerY - 4);

    // Generate QR Code via FitFuelQRCode bundle
    let qrGenerated = false;
    if (typeof window !== 'undefined' && window.FitFuelQRCode && window.FitFuelQRCode.toDataURL) {
      try {
        const qrDataUrl = await window.FitFuelQRCode.toDataURL(recipe.deepLinkUrl || window.location.href, {
          margin: 1,
          width: 140,
          color: { dark: '#0f172a', light: '#ffffff' }
        });
        doc.addImage(qrDataUrl, 'PNG', margin, footerY, 26, 26);
        qrGenerated = true;
      } catch (err) {
        console.warn('[FitFuel Recipe Studio] QR Code generation error:', err);
      }
    }

    const qrTextOffset = qrGenerated ? margin + 30 : margin;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('SCAN TO VIEW & LOG IN FITFUEL APP', qrTextOffset, footerY + 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Point camera at the QR code to open this recipe directly in your FitFuel food log.', qrTextOffset, footerY + 13);
    doc.text(`Deep link: ${recipe.deepLinkUrl || 'fitfuel://recipe/' + recipe.id}`, qrTextOffset, footerY + 18);

    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text('FitFuel Athletic Performance OS · Freeform Recipe Studio & In-App Vault', pageWidth - margin, pageHeight - 10, { align: 'right' });

    // 10. Direct Client-Side Download
    const cleanFileName = (recipe.title || 'recipe')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') + '_recipe.pdf';

    doc.save(cleanFileName);
    return cleanFileName;
  }

  // --- UI Modal Initialization and Bindings ---
  let currentParsedRecipe = null;

  function initRecipeStudioUI() {
    const modal = document.getElementById('recipeBuilderModal');
    if (!modal) return;

    // Inject the Freeform Voice Studio Canvas structure into #recipeBuilderModal
    modal.innerHTML = `
      <div class="modal-card" style="max-width:660px;padding:0;overflow:hidden;border-radius:24px;">
        <!-- Header -->
        <div style="display:flex;align-items:center;justify-content:space-between;padding:18px 24px;border-bottom:1px solid var(--glass-border);background:var(--glass-surface-subtle);">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:40px;height:40px;border-radius:12px;background:rgba(37,99,235,0.1);display:flex;align-items:center;justify-content:center;color:#2563eb;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
            </div>
            <div>
              <span class="section-kicker" style="color:#2563eb;font-size:0.75rem;font-weight:800;letter-spacing:0.06em;">VOICE & FREEFORM RECIPE STUDIO</span>
              <h2 style="margin:2px 0 0;font-size:1.15rem;font-weight:800;color:var(--glass-text-primary);">Dictate or Type Recipe</h2>
            </div>
          </div>
          <button class="close-btn" id="closeRecipeStudioBtn" style="font-size:1.4rem;background:none;border:none;cursor:pointer;color:var(--glass-text-secondary);">&times;</button>
        </div>

        <!-- Mode 1: Dictation & Freeform Canvas View -->
        <div id="recipeInputStage" style="padding:22px 24px;">
          <!-- Mic Toolbar & Live Audio Waveform Status -->
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;padding:10px 14px;background:rgba(37,99,235,0.05);border:1px solid rgba(37,99,235,0.15);border-radius:14px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <button type="button" id="recipeMicToggleBtn" class="solid-button" style="background:#2563eb;width:40px;height:40px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative;flex-shrink:0;" title="Click to start/stop voice dictation">
                <svg id="recipeMicIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
                <span id="recipeMicPulseRing" style="display:none;position:absolute;inset:-4px;border-radius:50%;border:2px solid #ef4444;animation:ping 1.2s cubic-bezier(0,0,0.2,1) infinite;"></span>
              </button>
              <div>
                <b style="font-size:0.86rem;color:var(--glass-text-primary);display:block;" id="recipeMicStatusText">Ready for Voice Dictation</b>
                <span style="font-size:0.75rem;color:var(--glass-text-secondary);" id="recipeMicSubtext">Tap the mic and speak naturally, or type directly into the canvas below</span>
              </div>
            </div>

            <!-- Waveform Animation Bars -->
            <div id="recipeWaveformBars" style="display:none;align-items:center;gap:3px;height:22px;">
              <span style="width:3px;height:8px;background:#ef4444;border-radius:3px;animation:wave 0.8s ease-in-out infinite;"></span>
              <span style="width:3px;height:18px;background:#ef4444;border-radius:3px;animation:wave 0.8s ease-in-out infinite 0.2s;"></span>
              <span style="width:3px;height:12px;background:#ef4444;border-radius:3px;animation:wave 0.8s ease-in-out infinite 0.4s;"></span>
              <span style="width:3px;height:22px;background:#ef4444;border-radius:3px;animation:wave 0.8s ease-in-out infinite 0.1s;"></span>
              <span style="width:3px;height:10px;background:#ef4444;border-radius:3px;animation:wave 0.8s ease-in-out infinite 0.3s;"></span>
            </div>
          </div>

          <!-- Freeform Canvas Textarea -->
          <div style="position:relative;margin-bottom:14px;">
            <textarea id="recipeFreeformInput" rows="7" style="width:100%;box-sizing:border-box;padding:14px 16px;border-radius:14px;border:1px solid var(--border-color);background:rgba(255,255,255,0.05);color:var(--glass-text-primary);font-size:0.92rem;line-height:1.6;font-family:inherit;resize:vertical;min-height:160px;" placeholder="Dictate or type freely: e.g., '2 scoops whey protein, 80g rolled oats, 1 tbsp peanut butter, 200ml almond milk. Blend for 60 seconds on high speed...'"></textarea>
          </div>

          <!-- Quick Template Chips -->
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:18px;">
            <span style="font-size:0.75rem;color:var(--glass-text-secondary);font-weight:700;">TRY PRESET:</span>
            <button type="button" class="preset-chip-btn" data-preset="smoothie" style="font-size:0.76rem;padding:4px 10px;border-radius:20px;border:1px solid #bfdbfe;background:rgba(37,99,235,0.06);color:#2563eb;cursor:pointer;">
              Whey Oats Smoothie
            </button>
            <button type="button" class="preset-chip-btn" data-preset="bowl" style="font-size:0.76rem;padding:4px 10px;border-radius:20px;border:1px solid #bbf7d0;background:rgba(16,185,129,0.06);color:#10b981;cursor:pointer;">
              Chicken & Rice Bowl
            </button>
            <button type="button" class="preset-chip-btn" data-preset="eggs" style="font-size:0.76rem;padding:4px 10px;border-radius:20px;border:1px solid #fde68a;background:rgba(245,158,11,0.06);color:#b45309;cursor:pointer;">
              3 Eggs & Toast
            </button>
          </div>

          <!-- Prominent Action: Finish & Review Recipe -->
          <button type="button" id="recipeFinishBtn" class="solid-button full" style="width:100%;padding:13px;font-size:0.96rem;font-weight:800;background:linear-gradient(135deg,#2563eb,#1d4ed8);border-radius:12px;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 4px 14px rgba(37,99,235,0.3);cursor:pointer;">
            <span>Finish &amp; Review Recipe</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>

        <!-- Mode 2: Structured Review & Post-Finish Dual Actions -->
        <div id="recipeReviewStage" style="display:none;padding:22px 24px;max-height:80vh;overflow-y:auto;">
          <!-- Recipe Header Edit -->
          <div style="margin-bottom:16px;">
            <label style="font-size:0.75rem;font-weight:800;color:var(--glass-text-secondary);text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:4px;">Recipe Title</label>
            <input type="text" id="recipeReviewTitle" style="width:100%;box-sizing:border-box;padding:10px 14px;border-radius:10px;border:1px solid var(--border-color);background:rgba(255,255,255,0.06);color:var(--glass-text-primary);font-size:1.05rem;font-weight:800;">
          </div>

          <!-- Meta Pill Row -->
          <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
            <span id="recipeReviewAuthorBadge" style="font-size:0.78rem;padding:4px 10px;border-radius:99px;background:rgba(255,255,255,0.08);color:var(--glass-text-primary);">Jordan Davis</span>
            <span id="recipeReviewTimerBadge" style="font-size:0.78rem;padding:4px 10px;border-radius:99px;background:rgba(37,99,235,0.1);color:#2563eb;font-weight:700;">Prep: 5m · Cook: 15m</span>
            <span id="recipeReviewServingsBadge" style="font-size:0.78rem;padding:4px 10px;border-radius:99px;background:rgba(16,185,129,0.1);color:#10b981;font-weight:700;">1 Serving</span>
          </div>

          <!-- Macro Cards Grid -->
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:18px;" id="recipeReviewMacroGrid">
            <div style="padding:10px 8px;border-radius:12px;background:rgba(37,99,235,0.08);border:1px solid rgba(37,99,235,0.2);text-align:center;">
              <span style="font-size:0.7rem;color:#2563eb;font-weight:800;display:block;">CALORIES</span>
              <b style="font-size:1.1rem;color:var(--glass-text-primary);" id="recipeReviewKcal">0</b>
            </div>
            <div style="padding:10px 8px;border-radius:12px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.2);text-align:center;">
              <span style="font-size:0.7rem;color:#10b981;font-weight:800;display:block;">PROTEIN</span>
              <b style="font-size:1.1rem;color:var(--glass-text-primary);" id="recipeReviewProtein">0g</b>
            </div>
            <div style="padding:10px 8px;border-radius:12px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.2);text-align:center;">
              <span style="font-size:0.7rem;color:#f59e0b;font-weight:800;display:block;">CARBS</span>
              <b style="font-size:1.1rem;color:var(--glass-text-primary);" id="recipeReviewCarbs">0g</b>
            </div>
            <div style="padding:10px 8px;border-radius:12px;background:rgba(168,85,247,0.08);border:1px solid rgba(168,85,247,0.2);text-align:center;">
              <span style="font-size:0.7rem;color:#a855f7;font-weight:800;display:block;">FATS</span>
              <b style="font-size:1.1rem;color:var(--glass-text-primary);" id="recipeReviewFats">0g</b>
            </div>
          </div>

          <!-- Structured Ingredients Table -->
          <div style="margin-bottom:18px;">
            <b style="font-size:0.86rem;color:var(--glass-text-primary);display:block;margin-bottom:8px;">Structured Ingredients</b>
            <div id="recipeReviewIngredientsList" style="display:flex;flex-direction:column;gap:6px;max-height:160px;overflow-y:auto;padding-right:4px;"></div>
          </div>

          <!-- Numbered Cooking Steps -->
          <div style="margin-bottom:20px;">
            <b style="font-size:0.86rem;color:var(--glass-text-primary);display:block;margin-bottom:8px;">Numbered Instructions &amp; Timers</b>
            <div id="recipeReviewStepsList" style="display:flex;flex-direction:column;gap:8px;"></div>
          </div>

          <!-- POST-FINISH DUAL ACTIONS ("Save Recipe" & "Export as PDF") -->
          <div style="display:flex;gap:10px;margin-bottom:10px;">
            <button type="button" id="recipeSaveVaultBtn" class="solid-button" style="flex:1;padding:12px 14px;background:#10b981;color:#fff;font-weight:800;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:6px;box-shadow:0 4px 12px rgba(16,185,129,0.25);cursor:pointer;">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              <span>Save Recipe</span>
            </button>
            <button type="button" id="recipeExportPdfBtn" class="solid-button" style="flex:1;padding:12px 14px;background:#2563eb;color:#fff;font-weight:800;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:6px;box-shadow:0 4px 12px rgba(37,99,235,0.25);cursor:pointer;">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Export as PDF</span>
            </button>
          </div>

          <div style="display:flex;gap:10px;">
            <button type="button" id="recipeReviewBackBtn" class="outline-button" style="flex:1;padding:9px;font-size:0.84rem;">
              &larr; Back to Edit
            </button>
            <button type="button" id="recipeReviewLogTodayBtn" class="outline-button" style="flex:1;padding:9px;font-size:0.84rem;border-color:#38bdf8;color:#0284c7;">
              + Add to Today's Food Log
            </button>
          </div>
        </div>
      </div>
    `;

    // Wire up events
    const closeBtn = document.getElementById('closeRecipeStudioBtn');
    if (closeBtn) closeBtn.onclick = () => {
      SpeechEngine.stop();
      if (typeof closeModal === 'function') closeModal('#recipeBuilderModal');
      modal.classList.remove('open');
    };

    // Close on escape or outside click
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && SpeechEngine.getStatus()) {
        SpeechEngine.stop();
      }
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal && SpeechEngine.getStatus()) {
        SpeechEngine.stop();
      }
    });

    // Preset chips
    modal.querySelectorAll('.preset-chip-btn').forEach(btn => {
      btn.onclick = () => {
        const p = btn.getAttribute('data-preset');
        const input = document.getElementById('recipeFreeformInput');
        if (!input) return;
        if (p === 'smoothie') {
          input.value = "High-Protein Whey & Oats Smoothie:\n2 scoops whey protein\n80g rolled oats\n1 tbsp peanut butter\n200ml almond milk\n1 medium banana\nBlend for 60 seconds on high speed until smooth. Drink immediately post-workout.";
        } else if (p === 'bowl') {
          input.value = "Grilled Chicken & Basmati Power Bowl:\n180g chicken breast\n150g basmati rice\n100g steamed broccoli\n1 tbsp olive oil\nGrill chicken for 12 minutes on medium heat. Steam broccoli and serve hot with cooked basmati rice.";
        } else if (p === 'eggs') {
          input.value = "Power Morning Eggs & Whole Wheat Toast:\n3 whole eggs\n2 slices whole wheat bread\n10g butter\n100g cherry tomatoes\nScramble eggs in butter for 4 minutes. Toast bread and serve with fresh tomatoes.";
        }
      };
    });

    // Mic Toggle
    const micBtn = document.getElementById('recipeMicToggleBtn');
    const micRing = document.getElementById('recipeMicPulseRing');
    const micStatus = document.getElementById('recipeMicStatusText');
    const micSub = document.getElementById('recipeMicSubtext');
    const waveform = document.getElementById('recipeWaveformBars');
    const inputCanvas = document.getElementById('recipeFreeformInput');

    if (micBtn) {
      micBtn.onclick = () => {
        if (SpeechEngine.getStatus()) {
          SpeechEngine.stop();
        } else {
          SpeechEngine.start(
            (finalText, interimText) => {
              if (finalText) {
                const cur = inputCanvas.value;
                inputCanvas.value = cur ? (cur.trim() + ' ' + finalText.trim()) : finalText.trim();
              }
              if (interimText && micSub) {
                micSub.textContent = `"${interimText.trim()}..."`;
              }
            },
            (listening) => {
              if (micRing) micRing.style.display = listening ? 'block' : 'none';
              if (waveform) waveform.style.display = listening ? 'flex' : 'none';
              if (micBtn) micBtn.style.background = listening ? '#ef4444' : '#2563eb';
              if (micStatus) micStatus.textContent = listening ? 'Listening... Speak your recipe' : 'Ready for Voice Dictation';
              if (micSub) micSub.textContent = listening ? 'Transcribing live audio directly into the canvas...' : 'Tap the mic and speak naturally, or type directly into the canvas below';
            },
            (errMsg) => {
              if (micStatus) micStatus.textContent = 'Voice Input Notice';
              if (micSub) micSub.textContent = errMsg;
              if (typeof toast === 'function') toast(errMsg);
            }
          );
        }
      };
    }

    // Finish & Review button
    const finishBtn = document.getElementById('recipeFinishBtn');
    if (finishBtn) {
      finishBtn.onclick = () => {
        const raw = inputCanvas ? inputCanvas.value.trim() : '';
        if (!raw) {
          if (typeof toast === 'function') toast('Please dictate or type ingredients first.');
          return;
        }

        try {
          SpeechEngine.stop();
          const author = (typeof getActiveProfile === 'function') ? getActiveProfile().name : 'Jordan Davis';
          currentParsedRecipe = parseFreeformRecipe(raw, author);
          renderReviewStage(currentParsedRecipe);
        } catch (err) {
          if (typeof toast === 'function') toast(err.message);
        }
      };
    }

    // Post-Finish Dual Actions: "Save Recipe" and "Export as PDF"
    const saveBtn = document.getElementById('recipeSaveVaultBtn');
    if (saveBtn) {
      saveBtn.onclick = () => {
        if (!currentParsedRecipe) return;
        const titleInput = document.getElementById('recipeReviewTitle');
        if (titleInput) currentParsedRecipe.title = titleInput.value.trim() || currentParsedRecipe.title;

        RecipeVault.save(currentParsedRecipe);
        if (typeof toast === 'function') toast(`Saved "${currentParsedRecipe.title}" to Recipe Vault!`);
        if (typeof closeModal === 'function') closeModal('#recipeBuilderModal');
      };
    }

    const exportBtn = document.getElementById('recipeExportPdfBtn');
    if (exportBtn) {
      exportBtn.onclick = async () => {
        if (!currentParsedRecipe) return;
        const titleInput = document.getElementById('recipeReviewTitle');
        if (titleInput) currentParsedRecipe.title = titleInput.value.trim() || currentParsedRecipe.title;

        try {
          if (typeof toast === 'function') toast('Generating interactive recipe PDF...');
          await generateRecipePdf(currentParsedRecipe);
          if (typeof toast === 'function') toast('Recipe auto-saved to Vault & PDF downloaded!');
        } catch (err) {
          if (typeof toast === 'function') toast('PDF Error: ' + err.message);
        }
      };
    }

    // Back to edit
    const backBtn = document.getElementById('recipeReviewBackBtn');
    if (backBtn) {
      backBtn.onclick = () => {
        const inp = document.getElementById('recipeInputStage');
        const rev = document.getElementById('recipeReviewStage');
        if (inp) inp.style.display = 'block';
        if (rev) rev.style.display = 'none';
      };
    }

    // Add to Today's Food Log
    const logTodayBtn = document.getElementById('recipeReviewLogTodayBtn');
    if (logTodayBtn) {
      logTodayBtn.onclick = () => {
        if (!currentParsedRecipe) return;
        addRecipeToFoodLog(currentParsedRecipe);
        if (typeof closeModal === 'function') closeModal('#recipeBuilderModal');
      };
    }
  }

  function renderReviewStage(recipe) {
    const inp = document.getElementById('recipeInputStage');
    const rev = document.getElementById('recipeReviewStage');
    if (inp) inp.style.display = 'none';
    if (rev) rev.style.display = 'block';

    const titleEl = document.getElementById('recipeReviewTitle');
    if (titleEl) titleEl.value = recipe.title;

    const timerBadge = document.getElementById('recipeReviewTimerBadge');
    if (timerBadge) timerBadge.textContent = recipe.timerText;

    const authorBadge = document.getElementById('recipeReviewAuthorBadge');
    if (authorBadge) authorBadge.textContent = recipe.author;

    const kcalEl = document.getElementById('recipeReviewKcal');
    const pEl = document.getElementById('recipeReviewProtein');
    const cEl = document.getElementById('recipeReviewCarbs');
    const fEl = document.getElementById('recipeReviewFats');

    if (kcalEl) kcalEl.textContent = `${recipe.macros.calories} kcal`;
    if (pEl) pEl.textContent = `${recipe.macros.protein}g`;
    if (cEl) cEl.textContent = `${recipe.macros.carbs}g`;
    if (fEl) fEl.textContent = `${recipe.macros.fats}g`;

    // Ingredients list
    const ingContainer = document.getElementById('recipeReviewIngredientsList');
    if (ingContainer) {
      ingContainer.innerHTML = (recipe.ingredients || []).map(ing => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:rgba(255,255,255,0.04);border:1px solid var(--glass-border);border-radius:10px;">
          <div>
            <b style="font-size:0.86rem;color:var(--glass-text-primary);">${ing.name}</b>
            <span style="font-size:0.78rem;color:var(--glass-text-secondary);margin-left:6px;">(${ing.quantity} ${ing.unit})</span>
          </div>
          <b style="font-size:0.82rem;color:#2563eb;">${ing.calories} kcal</b>
        </div>
      `).join('');
    }

    // Steps list
    const stepsContainer = document.getElementById('recipeReviewStepsList');
    if (stepsContainer) {
      stepsContainer.innerHTML = (recipe.steps || []).map((step, idx) => `
        <div style="display:flex;gap:10px;padding:8px 10px;background:rgba(255,255,255,0.03);border-radius:8px;">
          <span style="width:22px;height:22px;border-radius:50%;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:800;flex-shrink:0;">${idx + 1}</span>
          <p style="margin:0;font-size:0.84rem;color:var(--glass-text-primary);line-height:1.4;">${step}</p>
        </div>
      `).join('');
    }
  }

  function addRecipeToFoodLog(recipe) {
    if (typeof store !== 'undefined') {
      const d = (typeof today === 'function') ? today() : ((window.today && typeof window.today === 'function') ? window.today() : new Date().toISOString().slice(0, 10));
      const currentLog = store.get('log', {});
      currentLog[d] = currentLog[d] || [];
      currentLog[d].push({
        meal: 'Lunch',
        name: recipe.title,
        detail: `${recipe.ingredients.length} ingredients · ${recipe.macros.protein}g P · ${recipe.macros.carbs}g C`,
        portion: 1,
        k: recipe.macros.calories,
        calories: recipe.macros.calories,
        p: recipe.macros.protein,
        c: recipe.macros.carbs,
        f: recipe.macros.fats,
        icon: '🍳'
      });
      store.set('log', currentLog);
      if (typeof renderFoodLog === 'function') renderFoodLog();
      if (typeof renderDashboard === 'function') renderDashboard();
      if (typeof toast === 'function') toast(`Added "${recipe.title}" (${recipe.macros.calories} kcal) to today's log!`);
    }
  }

  // --- Render In-App Recipe Vault in User's Library ("My Foods") ---
  function renderRecipeVaultInMyFoods() {
    const grid = document.getElementById('savedFoodsGrid');
    if (!grid) return;

    // Check if vault section is already injected; if not, add it
    let vaultSection = document.getElementById('recipeVaultSection');
    if (!vaultSection) {
      vaultSection = document.createElement('div');
      vaultSection.id = 'recipeVaultSection';
      vaultSection.style.cssText = 'width:100%;margin-bottom:28px;';
      vaultSection.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <span class="section-kicker" style="color:#2563eb;font-size:0.75rem;font-weight:800;">PERSISTENT VAULT</span>
            <h3 style="margin:2px 0 0;font-size:1.1rem;font-weight:800;color:var(--glass-text-primary);">In-App Recipe Vault</h3>
          </div>
          <button type="button" class="solid-button small" id="openNewVoiceRecipeBtn" style="background:#2563eb;padding:6px 14px;font-size:0.8rem;border-radius:8px;">
            + New Voice Recipe
          </button>
        </div>
        <div id="recipeVaultGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;"></div>
      `;

      grid.parentNode.insertBefore(vaultSection, grid);

      const newBtn = document.getElementById('openNewVoiceRecipeBtn');
      if (newBtn) {
        newBtn.onclick = () => {
          if (typeof openRecipeBuilder === 'function') openRecipeBuilder();
          else if (typeof openModal === 'function') openModal('#recipeBuilderModal');
        };
      }
    }

    const vaultGrid = document.getElementById('recipeVaultGrid');
    if (!vaultGrid) return;

    const recipes = RecipeVault.getAll();
    if (recipes.length === 0) {
      vaultGrid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:24px;border:1px dashed var(--border-color);border-radius:14px;color:var(--glass-text-secondary);">
          <p style="margin:0 0 8px;">No custom recipes saved yet.</p>
          <button type="button" class="text-button" onclick="window.FitFuelRecipeStudio.openStudio()" style="color:#2563eb;font-weight:700;">+ Dictate First Recipe</button>
        </div>
      `;
      return;
    }

    vaultGrid.innerHTML = recipes.map(r => `
      <article class="panel saved-food-card" style="display:flex;flex-direction:column;justify-content:space-between;border-radius:16px;padding:16px;background:var(--glass-surface-subtle);border:1px solid var(--glass-border);">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">
            <span class="section-kicker" style="color:#2563eb;font-size:0.72rem;font-weight:800;">RECIPE VAULT</span>
            <span style="font-size:0.72rem;color:var(--glass-text-secondary);">${r.timerText || 'Ready in 15m'}</span>
          </div>
          <h4 style="margin:0 0 6px;color:var(--glass-text-primary);font-size:1.02rem;font-weight:800;line-height:1.3;">${r.title}</h4>
          <p style="margin:0 0 10px;font-size:0.78rem;color:var(--glass-text-secondary);">By ${r.author || 'Jordan Davis'} · ${r.ingredients ? r.ingredients.length : 0} ingredients</p>
          
          <!-- Macro Pill Bar -->
          <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap;">
            <span style="font-size:0.75rem;padding:3px 8px;border-radius:6px;background:rgba(37,99,235,0.08);color:#2563eb;font-weight:700;">${r.macros.calories} kcal</span>
            <span style="font-size:0.75rem;padding:3px 8px;border-radius:6px;background:rgba(16,185,129,0.08);color:#10b981;font-weight:700;">${r.macros.protein}g P</span>
            <span style="font-size:0.75rem;padding:3px 8px;border-radius:6px;background:rgba(245,158,11,0.08);color:#b45309;font-weight:700;">${r.macros.carbs}g C</span>
            <span style="font-size:0.75rem;padding:3px 8px;border-radius:6px;background:rgba(168,85,247,0.08);color:#7e22ce;font-weight:700;">${r.macros.fats}g F</span>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
          <!-- PERSISTENT EXPORT AS PDF BUTTON -->
          <button type="button" class="solid-button small btn-export-recipe-pdf" data-recipe-id="${r.id}" style="background:#2563eb;color:#fff;width:100%;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;padding:7px 12px;border-radius:8px;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Export as PDF</span>
          </button>
          <div style="display:flex;gap:6px;">
            <button type="button" class="outline-button small btn-view-recipe-details" data-recipe-id="${r.id}" style="flex:1;font-size:0.78rem;padding:5px 8px;">
              View Details
            </button>
            <button type="button" class="outline-button small btn-add-recipe-today" data-recipe-id="${r.id}" style="flex:1;font-size:0.78rem;padding:5px 8px;border-color:#10b981;color:#10b981;">
              + Log Today
            </button>
          </div>
        </div>
      </article>
    `).join('');

    // Attach click listeners to cards
    vaultGrid.querySelectorAll('.btn-export-recipe-pdf').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const rid = btn.getAttribute('data-recipe-id');
        const recipe = RecipeVault.getById(rid);
        if (recipe) {
          if (typeof toast === 'function') toast('Exporting printable recipe PDF...');
          try {
            await generateRecipePdf(recipe);
            if (typeof toast === 'function') toast(`Downloaded "${recipe.title}" PDF!`);
          } catch (err) {
            if (typeof toast === 'function') toast('Export error: ' + err.message);
          }
        }
      };
    });

    vaultGrid.querySelectorAll('.btn-view-recipe-details').forEach(btn => {
      btn.onclick = () => {
        const rid = btn.getAttribute('data-recipe-id');
        const recipe = RecipeVault.getById(rid);
        if (recipe) showRecipeDetailModal(recipe);
      };
    });

    vaultGrid.querySelectorAll('.btn-add-recipe-today').forEach(btn => {
      btn.onclick = () => {
        const rid = btn.getAttribute('data-recipe-id');
        const recipe = RecipeVault.getById(rid);
        if (recipe) addRecipeToFoodLog(recipe);
      };
    });
  }

  // --- Recipe Detail Modal ---
  function showRecipeDetailModal(recipe) {
    let modal = document.getElementById('recipeDetailModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.id = 'recipeDetailModal';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="modal-card" style="max-width:580px;padding:24px;border-radius:24px;max-height:85vh;overflow-y:auto;">
        <div class="modal-head" style="margin-bottom:14px;">
          <div>
            <span class="section-kicker" style="color:#2563eb;">IN-APP RECIPE VAULT</span>
            <h2 style="margin:2px 0;font-size:1.25rem;">${recipe.title}</h2>
            <p style="margin:0;font-size:0.82rem;color:var(--glass-text-secondary);">${recipe.author || 'Jordan Davis'} · ${recipe.timerText || 'Ready in 15 mins'}</p>
          </div>
          <button class="close-btn" id="closeRecipeDetailModalBtn">&times;</button>
        </div>

        <!-- Macro Stats -->
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px;">
          <div style="padding:8px;background:rgba(37,99,235,0.08);border-radius:10px;text-align:center;">
            <span style="font-size:0.7rem;color:#2563eb;font-weight:700;">CALORIES</span>
            <b style="font-size:1rem;color:var(--glass-text-primary);display:block;">${recipe.macros.calories}</b>
          </div>
          <div style="padding:8px;background:rgba(16,185,129,0.08);border-radius:10px;text-align:center;">
            <span style="font-size:0.7rem;color:#10b981;font-weight:700;">PROTEIN</span>
            <b style="font-size:1rem;color:var(--glass-text-primary);display:block;">${recipe.macros.protein}g</b>
          </div>
          <div style="padding:8px;background:rgba(245,158,11,0.08);border-radius:10px;text-align:center;">
            <span style="font-size:0.7rem;color:#b45309;font-weight:700;">CARBS</span>
            <b style="font-size:1rem;color:var(--glass-text-primary);display:block;">${recipe.macros.carbs}g</b>
          </div>
          <div style="padding:8px;background:rgba(168,85,247,0.08);border-radius:10px;text-align:center;">
            <span style="font-size:0.7rem;color:#7e22ce;font-weight:700;">FATS</span>
            <b style="font-size:1rem;color:var(--glass-text-primary);display:block;">${recipe.macros.fats}g</b>
          </div>
        </div>

        <!-- Ingredients Checklist -->
        <div style="margin-bottom:16px;">
          <b style="font-size:0.86rem;color:var(--glass-text-primary);display:block;margin-bottom:8px;">Ingredients Checklist</b>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${(recipe.ingredients || []).map(i => `
              <label style="display:flex;align-items:center;gap:10px;padding:7px 10px;background:rgba(255,255,255,0.04);border-radius:8px;cursor:pointer;font-size:0.85rem;">
                <input type="checkbox" style="width:16px;height:16px;accent-color:#2563eb;">
                <span style="flex:1;color:var(--glass-text-primary);"><b>${i.quantity} ${i.unit}</b> ${i.name}</span>
                <span style="font-size:0.78rem;color:#2563eb;font-weight:700;">${i.calories} kcal</span>
              </label>
            `).join('')}
          </div>
        </div>

        <!-- Directions -->
        <div style="margin-bottom:20px;">
          <b style="font-size:0.86rem;color:var(--glass-text-primary);display:block;margin-bottom:8px;">Cooking Directions</b>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${(recipe.steps || []).map((step, idx) => `
              <div style="display:flex;gap:10px;align-items:flex-start;">
                <span style="width:20px;height:20px;border-radius:50%;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;font-size:0.72rem;font-weight:800;flex-shrink:0;margin-top:2px;">${idx + 1}</span>
                <p style="margin:0;font-size:0.84rem;color:var(--glass-text-primary);line-height:1.4;">${step}</p>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Persistent PDF Export & Log Buttons -->
        <div style="display:flex;gap:10px;">
          <button type="button" id="modalDetailExportPdfBtn" class="solid-button" style="flex:1;background:#2563eb;padding:11px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Export as PDF</span>
          </button>
          <button type="button" id="modalDetailLogTodayBtn" class="solid-button" style="flex:1;background:#10b981;padding:11px;font-weight:700;border-radius:10px;">
            + Log to Today's Meals
          </button>
        </div>
      </div>
    `;

    if (typeof openModal === 'function') openModal('#recipeDetailModal');
    else modal.classList.add('active');

    const closeBtn = document.getElementById('closeRecipeDetailModalBtn');
    if (closeBtn) closeBtn.onclick = () => {
      if (typeof closeModal === 'function') closeModal('#recipeDetailModal');
      else modal.classList.remove('active');
    };

    const expBtn = document.getElementById('modalDetailExportPdfBtn');
    if (expBtn) {
      expBtn.onclick = async () => {
        if (typeof toast === 'function') toast('Exporting printable recipe PDF...');
        try {
          await generateRecipePdf(recipe);
          if (typeof toast === 'function') toast(`Downloaded "${recipe.title}" PDF!`);
        } catch (err) {
          if (typeof toast === 'function') toast('Export error: ' + err.message);
        }
      };
    }

    const logBtn = document.getElementById('modalDetailLogTodayBtn');
    if (logBtn) {
      logBtn.onclick = () => {
        addRecipeToFoodLog(recipe);
        if (typeof closeModal === 'function') closeModal('#recipeDetailModal');
        else modal.classList.remove('active');
      };
    }
  }

  // --- Deep-link URL check on startup (?recipe=rec_...) ---
  function checkUrlForRecipeDeepLink() {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const recipeId = params.get('recipe');
      if (recipeId) {
        const recipe = RecipeVault.getById(recipeId);
        if (recipe) {
          setTimeout(() => {
            showRecipeDetailModal(recipe);
          }, 600);
        }
      }
    } catch (e) {}
  }

  // --- Global Namespace Exports ---
  if (typeof window !== 'undefined') {
    window.FitFuelRecipeStudio = {
      parseFreeformRecipe,
      generateRecipePdf,
      RecipeVault,
      SpeechEngine,
      openStudio: () => {
        initRecipeStudioUI();
        const inp = document.getElementById('recipeInputStage');
        const rev = document.getElementById('recipeReviewStage');
        if (inp) inp.style.display = 'block';
        if (rev) rev.style.display = 'none';
        if (typeof openModal === 'function') openModal('#recipeBuilderModal');
        const m = document.getElementById('recipeBuilderModal');
        if (m) m.classList.add('open');
      },
      refreshVaultUI: renderRecipeVaultInMyFoods,
      openRecipeDetailModal: showRecipeDetailModal
    };

    // Auto-init on DOMContentLoaded or immediate
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        initRecipeStudioUI();
        checkUrlForRecipeDeepLink();
      });
    } else {
      initRecipeStudioUI();
      checkUrlForRecipeDeepLink();
    }
  }
})();
