/* FitFuel Dual Product Barcode & QR Scanner with Manual Fallback and Product Inspection */
(function() {
  'use strict';

  // --- Offline Verified Nutrition Product Catalog ---
  const BUILTIN_BARCODE_PRODUCTS = {
    '737628064502': {
      barcode: '737628064502',
      name: 'Skippy Natural Creamy Peanut Butter',
      brand: 'Hormel Foods',
      servingSize: '32g (2 tbsp)',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 190,
      protein: 7,
      carbs: 6,
      fats: 16,
      sugar: 3,
      sodium: 150,
      ingredients: 'Roasted Peanuts, Sugar, Palm Oil, Salt.',
      allergens: ['Peanuts / Nuts'],
      imageUrl: null
    },
    '8901030922855': {
      barcode: '8901030922855',
      name: 'Epigamia Natural Greek Yogurt High-Protein',
      brand: 'Drums Food International',
      servingSize: '100g Cup',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 90,
      protein: 8.5,
      carbs: 5.5,
      fats: 4,
      sugar: 4,
      sodium: 48,
      ingredients: 'Pasteurized Double Toned Milk, Active Live Yogurt Cultures (S. thermophilus, L. bulgaricus).',
      allergens: ['Whey / Dairy', 'Lactose'],
      imageUrl: null
    },
    '011110038364': {
      barcode: '011110038364',
      name: 'Quaker Old Fashioned 100% Whole Rolled Oats',
      brand: 'Quaker Oats Co.',
      servingSize: '40g (1/2 cup)',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 150,
      protein: 5,
      carbs: 27,
      fats: 3,
      sugar: 1,
      sodium: 0,
      ingredients: '100% Whole Grain Rolled Oats.',
      allergens: ['Gluten (Oats)'],
      imageUrl: null
    },
    '041570054351': {
      barcode: '041570054351',
      name: 'Gold Standard 100% Whey Protein Double Rich Chocolate',
      brand: 'Optimum Nutrition (ON)',
      servingSize: '30.4g (1 scoop)',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 120,
      protein: 24,
      carbs: 3,
      fats: 1.5,
      sugar: 1,
      sodium: 130,
      ingredients: 'Protein Blend (Whey Protein Isolates, Whey Protein Concentrate, Whey Peptides), Cocoa, Natural and Artificial Flavors, Sunflower Lecithin, Acesulfame Potassium, Aminogen Enzyme Blend, Sucralose.',
      allergens: ['Whey / Dairy', 'Soy Lecithin'],
      imageUrl: null
    },
    '8906004450123': {
      barcode: '8906004450123',
      name: 'Amul High Protein Lassi Rose Refreshment',
      brand: 'GCMMF - Amul',
      servingSize: '200ml Tetrapack',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 130,
      protein: 15,
      carbs: 11,
      fats: 1.5,
      sugar: 9,
      sodium: 70,
      ingredients: 'Milk Solids, High Protein Whey Isolate, Cane Sugar, Natural Rose Flavor, Active Lassi Culture.',
      allergens: ['Whey / Dairy'],
      imageUrl: null
    },
    '038000138416': {
      barcode: '038000138416',
      name: 'Kellogg\'s Special K High Protein Cereal',
      brand: 'Kellogg Company',
      servingSize: '60g Serving',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 210,
      protein: 15,
      carbs: 39,
      fats: 1.5,
      sugar: 9,
      sodium: 220,
      ingredients: 'Wheat Gluten, Whole Grain Wheat, Rice, Soy Protein Isolate, Defatted Soy Grits, Sugar, Salt.',
      allergens: ['Gluten', 'Soy', 'Wheat'],
      imageUrl: null
    }
  };

  let videoStream = null;
  let scanInterval = null;
  let detector = null;
  let isTorchOn = false;
  let activeProduct = null;

  async function initDetector() {
    if ('BarcodeDetector' in window) {
      try {
        const supported = await BarcodeDetector.getSupportedFormats();
        if (supported.length > 0) {
          detector = new BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code', 'code_128', 'code_39']
          });
        }
      } catch (e) {
        console.warn('[FitFuel Barcode] BarcodeDetector init error:', e);
      }
    }
  }

  // Detect allergens from ingredients text
  function extractAllergens(ingredientsText, rawAllergensTag = []) {
    const list = [];
    const text = (ingredientsText || '').toLowerCase();

    if (text.includes('milk') || text.includes('whey') || text.includes('dairy') || text.includes('cheese') || text.includes('casein')) {
      list.push('Whey / Dairy');
    }
    if (text.includes('peanut') || text.includes('almond') || text.includes('cashew') || text.includes('walnut') || text.includes('nut')) {
      list.push('Peanuts / Tree Nuts');
    }
    if (text.includes('wheat') || text.includes('gluten') || text.includes('barley') || text.includes('rye')) {
      list.push('Gluten / Wheat');
    }
    if (text.includes('soy') || text.includes('soya') || text.includes('lecithin')) {
      list.push('Soy');
    }
    if (text.includes('egg') || text.includes('albumen')) {
      list.push('Eggs');
    }
    if (text.includes('fish') || text.includes('salmon') || text.includes('tuna') || text.includes('prawn')) {
      list.push('Fish / Shellfish');
    }

    if (Array.isArray(rawAllergensTag)) {
      rawAllergensTag.forEach(a => {
        const clean = a.replace(/^[a-z]+:/i, '').replace(/[-_]/g, ' ');
        if (clean && !list.some(l => l.toLowerCase().includes(clean.toLowerCase()))) {
          list.push(clean.charAt(0).toUpperCase() + clean.slice(1));
        }
      });
    }

    return list.length > 0 ? [...new Set(list)] : ['No common allergens detected'];
  }

  async function fetchProductByBarcode(barcode) {
    const cleanCode = String(barcode).trim().replace(/[\s\-]/g, '');
    if (!cleanCode || cleanCode.length < 4) {
      throw new Error('Please enter a valid numeric barcode (8, 12, or 13 digits).');
    }

    // 1. Check built-in catalog for instant zero-latency match
    if (BUILTIN_BARCODE_PRODUCTS[cleanCode]) {
      return { ...BUILTIN_BARCODE_PRODUCTS[cleanCode] };
    }

    // 2. Query OpenFoodFacts API
    try {
      const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json`;
      const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 1 && data.product) {
          const p = data.product;
          const nutriments = p.nutriments || {};

          const name = p.product_name || p.product_name_en || p.generic_name || 'Inspected Food Product';
          const brand = p.brands || 'Commercial Nutrition Brand';
          const calories = Math.round(nutriments['energy-kcal_100g'] || (nutriments['energy_100g'] ? nutriments['energy_100g'] / 4.184 : 0));
          const protein = Math.round((nutriments['proteins_100g'] || 0) * 10) / 10;
          const carbs = Math.round((nutriments['carbohydrates_100g'] || 0) * 10) / 10;
          const fats = Math.round((nutriments['fat_100g'] || 0) * 10) / 10;
          const sugar = Math.round((nutriments['sugars_100g'] || 0) * 10) / 10;
          const sodium = Math.round((nutriments['sodium_100g'] || (nutriments['salt_100g'] ? nutriments['salt_100g'] * 400 : 0)));
          const serving = p.serving_size || '100g Serving';
          const ingredients = p.ingredients_text || p.ingredients_text_en || 'Full ingredients registered on packaging.';
          const allergens = extractAllergens(ingredients, p.allergens_tags || []);

          return {
            barcode: cleanCode,
            name: `${name}`,
            brand: brand,
            servingSize: serving,
            mfgDate: p.manufacturing_date || 'Not listed',
            expiryDate: p.expiration_date || 'Not listed',
            calories: calories || 0,
            protein: protein,
            carbs: carbs,
            fats: fats,
            sugar: sugar,
            sodium: sodium,
            ingredients: ingredients,
            allergens: allergens,
            imageUrl: p.image_url || null
          };
        }
      }
    } catch (apiErr) {
      console.warn('[FitFuel Barcode] OpenFoodFacts lookup timed out or failed:', apiErr.message);
    }

    // 3. Not found: return an honest sentinel — never invent nutrition data,
    // dates, or allergen claims for an unknown barcode.
    return {
      notFound: true,
      barcode: cleanCode,
      name: 'Product not found',
      brand: 'Not in Open Food Facts',
      servingSize: '\u2014',
      mfgDate: 'Not listed',
      expiryDate: 'Not listed',
      calories: 0,
      protein: 0,
      carbs: 0,
      fats: 0,
      sugar: 0,
      sodium: 0,
      ingredients: 'This product was not found and no nutrition data is available. Enter the macros manually from the label.',
      allergens: ['Unknown \u2014 check the label'],
      imageUrl: null
    };
  }

  async function startScanner(videoEl, onDetected) {
    await initDetector();

    try {
      videoStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
      videoEl.srcObject = videoStream;
      await videoEl.play();

      if (detector) {
        scanInterval = setInterval(async () => {
          if (!videoEl || videoEl.readyState < 2) return;
          try {
            const barcodes = await detector.detect(videoEl);
            if (barcodes && barcodes.length > 0) {
              const code = barcodes[0].rawValue;
              if (code) {
                stopScanner(videoEl);
                if (onDetected) onDetected(code);
              }
            }
          } catch (err) {}
        }, 350);
      }
    } catch (err) {
      console.warn('[FitFuel Barcode] Camera stream error:', err);
      throw err;
    }
  }

  function stopScanner(videoEl) {
    if (scanInterval) {
      clearInterval(scanInterval);
      scanInterval = null;
    }
    if (videoStream) {
      videoStream.getTracks().forEach(t => t.stop());
      videoStream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
    isTorchOn = false;
  }

  async function toggleTorch() {
    if (!videoStream) throw new Error('Camera is not active.');
    const track = videoStream.getVideoTracks()[0];
    if (!track) throw new Error('Video track not available.');

    const capabilities = (typeof track.getCapabilities === 'function') ? track.getCapabilities() : {};
    if (!capabilities.torch) {
      throw new Error('Flashlight / Torch is not supported on this camera.');
    }

    isTorchOn = !isTorchOn;
    await track.applyConstraints({
      advanced: [{ torch: isTorchOn }]
    });
    return isTorchOn;
  }

  // --- UI Modal Initialization ---
  function initBarcodeModalUI() {
    const modal = document.getElementById('barcodeScannerModal');
    if (!modal) return;

    modal.innerHTML = `
      <div class="modal-card" style="max-width:540px;padding:0;overflow:hidden;border-radius:24px;">
        <!-- Header -->
        <div style="display:flex;align-items:center;justify-content:space-between;padding:18px 24px;border-bottom:1px solid var(--glass-border);background:var(--glass-surface-subtle);">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:38px;height:38px;border-radius:10px;background:rgba(16,185,129,0.1);display:flex;align-items:center;justify-content:center;color:#10b981;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 5v14"/><path d="M8 5v14"/><path d="M12 5v14"/><path d="M17 5v14"/><path d="M21 5v14"/></svg>
            </div>
            <div>
              <span class="section-kicker" style="color:#10b981;font-size:0.75rem;font-weight:800;">DUAL PRODUCT SCANNER</span>
              <h2 style="margin:2px 0 0;font-size:1.15rem;font-weight:800;color:var(--glass-text-primary);">Barcode &amp; QR Inspection</h2>
            </div>
          </div>
          <button class="close-btn" id="closeBarcodeStudioBtn" style="font-size:1.4rem;background:none;border:none;cursor:pointer;color:var(--glass-text-secondary);">&times;</button>
        </div>

        <!-- Mode Toggle Tabs (Camera View vs Manual Numeric Fallback) -->
        <div style="display:flex;padding:10px 24px 0;background:var(--glass-surface-subtle);border-bottom:1px solid var(--glass-border);gap:10px;">
          <button type="button" id="tabBarcodeCameraBtn" class="hub-subnav-btn active" style="padding:8px 16px;border-bottom:2px solid #10b981;font-weight:700;font-size:0.86rem;background:none;border-top:none;border-left:none;border-right:none;cursor:pointer;color:#10b981;">
            Live Camera Stream
          </button>
          <button type="button" id="tabBarcodeManualBtn" class="hub-subnav-btn" style="padding:8px 16px;border-bottom:2px solid transparent;font-weight:700;font-size:0.86rem;background:none;border-top:none;border-left:none;border-right:none;cursor:pointer;color:var(--glass-text-secondary);">
            Enter Barcode Digits Manually
          </button>
        </div>

        <!-- STAGE 1: SCANNER INTERFACE -->
        <div id="barcodeScannerStage" style="padding:20px 24px;">
          <!-- 1. Live Camera Stream Section -->
          <div id="barcodeCameraSection">
            <div style="position:relative;width:100%;height:250px;background:#050505;border-radius:18px;overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,0.12);box-shadow:inset 0 0 40px rgba(0,0,0,0.8);">
              <video id="barcodeVideo" playsinline autoplay muted style="width:100%;height:100%;object-fit:cover;"></video>
              
              <!-- Targeted Bounding Box with Corner Accents -->
              <div style="position:absolute;width:230px;height:140px;border:2px dashed #10b981;border-radius:14px;box-shadow:0 0 25px rgba(16,185,129,0.35);pointer-events:none;display:flex;align-items:center;justify-content:center;">
                <!-- Animated Laser Line -->
                <div style="width:90%;height:2px;background:linear-gradient(90deg,transparent,#10b981,#34d399,transparent);box-shadow:0 0 8px #10b981;animation:laserSweep 2s ease-in-out infinite;"></div>
              </div>

              <!-- Flashlight / Torch Toggle Overlay Button -->
              <button type="button" id="barcodeTorchToggleBtn" style="position:absolute;top:12px;right:12px;background:rgba(0,0,0,0.65);border:1px solid rgba(255,255,255,0.25);border-radius:99px;padding:6px 12px;color:#fff;font-size:0.75rem;font-weight:700;display:flex;align-items:center;gap:6px;backdrop-filter:blur(6px);cursor:pointer;">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                <span id="barcodeTorchText">Torch: Off</span>
              </button>
            </div>

            <p style="text-align:center;font-size:0.8rem;color:var(--glass-text-secondary);margin:12px 0 16px;">
              Point camera at packaging 1D Barcode (UPC-A, EAN-13) or 2D QR Code.
            </p>

            <button type="button" id="switchToManualBarcodeBtn" class="outline-button full" style="width:100%;padding:10px;font-size:0.86rem;font-weight:700;border-color:#10b981;color:#10b981;border-radius:10px;">
              Enter Barcode Digits Manually (Hardware Fallback)
            </button>
          </div>

          <!-- 2. Manual Numeric Barcode Fallback (For iPhone / Hardware Restrictions) -->
          <div id="barcodeManualSection" style="display:none;">
            <div style="background:rgba(16,185,129,0.06);border:1px solid rgba(16,185,129,0.18);border-radius:14px;padding:12px 14px;margin-bottom:14px;">
              <b style="font-size:0.84rem;color:#10b981;display:block;">Manual Number Entry Mode</b>
              <span style="font-size:0.76rem;color:var(--glass-text-secondary);">Direct numeric keypad entry for iOS Safari or devices without webcam access.</span>
            </div>

            <div style="display:flex;gap:8px;margin-bottom:12px;">
              <input type="text" inputmode="numeric" pattern="[0-9]*" id="manualBarcodeInput" placeholder="Enter 8, 12, or 13 digits (e.g. 737628064502)" style="flex:1;padding:12px 14px;border-radius:10px;border:1px solid var(--border-color);background:rgba(255,255,255,0.06);color:var(--glass-text-primary);font-size:0.95rem;font-weight:700;letter-spacing:0.04em;">
              <button type="button" id="submitManualBarcodeBtn" class="solid-button" style="background:#10b981;padding:12px 18px;font-weight:800;border-radius:10px;cursor:pointer;">
                Lookup
              </button>
            </div>

            <!-- Quick Preset Chips -->
            <div style="margin-bottom:14px;">
              <span style="font-size:0.75rem;color:var(--glass-text-secondary);font-weight:700;display:block;margin-bottom:6px;">SAMPLE PRODUCTS TO TEST:</span>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <button type="button" class="sample-barcode-btn" data-code="737628064502" style="font-size:0.74rem;padding:4px 8px;border-radius:6px;border:1px solid var(--glass-border);background:rgba(255,255,255,0.04);color:var(--glass-text-primary);cursor:pointer;">
                  Skippy Peanut Butter (737628064502)
                </button>
                <button type="button" class="sample-barcode-btn" data-code="8901030922855" style="font-size:0.74rem;padding:4px 8px;border-radius:6px;border:1px solid var(--glass-border);background:rgba(255,255,255,0.04);color:var(--glass-text-primary);cursor:pointer;">
                  Epigamia Greek Yogurt (8901030922855)
                </button>
                <button type="button" class="sample-barcode-btn" data-code="011110038364" style="font-size:0.74rem;padding:4px 8px;border-radius:6px;border:1px solid var(--glass-border);background:rgba(255,255,255,0.04);color:var(--glass-text-primary);cursor:pointer;">
                  Quaker Rolled Oats (011110038364)
                </button>
                <button type="button" class="sample-barcode-btn" data-code="041570054351" style="font-size:0.74rem;padding:4px 8px;border-radius:6px;border:1px solid var(--glass-border);background:rgba(255,255,255,0.04);color:var(--glass-text-primary);cursor:pointer;">
                  ON Gold Whey Protein (041570054351)
                </button>
              </div>
            </div>
          </div>

          <div id="barcodeStatusMsg" style="font-size:0.82rem;color:var(--glass-text-secondary);min-height:20px;text-align:center;"></div>
        </div>

        <!-- STAGE 2: PRODUCT INSPECTION DETAILS VIEW -->
        <div id="barcodeInspectionStage" style="display:none;padding:22px 24px;max-height:80vh;overflow-y:auto;">
          <!-- Product Name & Brand Tag -->
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px;">
            <div>
              <span id="inspectBrandBadge" style="font-size:0.75rem;padding:3px 8px;border-radius:6px;background:rgba(16,185,129,0.12);color:#10b981;font-weight:800;letter-spacing:0.04em;">BRAND</span>
              <h3 id="inspectProductName" style="margin:6px 0 2px;font-size:1.18rem;font-weight:800;color:var(--glass-text-primary);">Product Name</h3>
              <span id="inspectServingBadge" style="font-size:0.8rem;color:var(--glass-text-secondary);">Serving: 100g</span>
            </div>
            <div style="text-align:right;">
              <span style="font-size:0.7rem;color:var(--glass-text-secondary);display:block;">BARCODE</span>
              <b id="inspectBarcodeNumber" style="font-size:0.82rem;font-family:monospace;color:var(--glass-text-primary);">000000000000</b>
            </div>
          </div>

          <!-- Manufacturing Date & Expiry / Shelf-Life Indicator -->
          <div style="display:flex;gap:10px;margin-bottom:16px;padding:10px 12px;background:rgba(255,255,255,0.04);border-radius:12px;border:1px solid var(--glass-border);">
            <div style="flex:1;">
              <span style="font-size:0.7rem;color:var(--glass-text-secondary);display:block;">MANUFACTURING DATE</span>
              <b id="inspectMfgDate" style="font-size:0.84rem;color:var(--glass-text-primary);">15 Aug 2026</b>
            </div>
            <div style="width:1px;background:var(--glass-border);"></div>
            <div style="flex:1;">
              <span style="font-size:0.7rem;color:#10b981;font-weight:700;display:block;">SHELF-LIFE &amp; EXPIRY</span>
              <b id="inspectExpiryDate" style="font-size:0.84rem;color:#10b981;">15 Aug 2027 (Fresh)</b>
            </div>
          </div>

          <!-- Complete Macro Breakdown Grid (Calories, Protein, Carbs, Fats, Sugar, Sodium) -->
          <div style="margin-bottom:16px;">
            <b style="font-size:0.8rem;color:var(--glass-text-secondary);text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:8px;">Complete Macronutrient &amp; Mineral Profile</b>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              <div style="padding:8px 10px;background:rgba(37,99,235,0.08);border-radius:10px;border:1px solid rgba(37,99,235,0.2);text-align:center;">
                <span style="font-size:0.68rem;color:#2563eb;font-weight:800;display:block;">CALORIES</span>
                <b id="inspectCalories" style="font-size:1.05rem;color:var(--glass-text-primary);">0 kcal</b>
              </div>
              <div style="padding:8px 10px;background:rgba(16,185,129,0.08);border-radius:10px;border:1px solid rgba(16,185,129,0.2);text-align:center;">
                <span style="font-size:0.68rem;color:#10b981;font-weight:800;display:block;">PROTEIN</span>
                <b id="inspectProtein" style="font-size:1.05rem;color:var(--glass-text-primary);">0g</b>
              </div>
              <div style="padding:8px 10px;background:rgba(245,158,11,0.08);border-radius:10px;border:1px solid rgba(245,158,11,0.2);text-align:center;">
                <span style="font-size:0.68rem;color:#f59e0b;font-weight:800;display:block;">TOTAL CARBS</span>
                <b id="inspectCarbs" style="font-size:1.05rem;color:var(--glass-text-primary);">0g</b>
              </div>
              <div style="padding:8px 10px;background:rgba(168,85,247,0.08);border-radius:10px;border:1px solid rgba(168,85,247,0.2);text-align:center;">
                <span style="font-size:0.68rem;color:#a855f7;font-weight:800;display:block;">TOTAL FATS</span>
                <b id="inspectFats" style="font-size:1.05rem;color:var(--glass-text-primary);">0g</b>
              </div>
              <div style="padding:8px 10px;background:rgba(236,72,153,0.08);border-radius:10px;border:1px solid rgba(236,72,153,0.2);text-align:center;">
                <span style="font-size:0.68rem;color:#ec4899;font-weight:800;display:block;">SUGARS</span>
                <b id="inspectSugar" style="font-size:1.05rem;color:var(--glass-text-primary);">0g</b>
              </div>
              <div style="padding:8px 10px;background:rgba(14,165,233,0.08);border-radius:10px;border:1px solid rgba(14,165,233,0.2);text-align:center;">
                <span style="font-size:0.68rem;color:#0ea5e9;font-weight:800;display:block;">SODIUM</span>
                <b id="inspectSodium" style="font-size:1.05rem;color:var(--glass-text-primary);">0mg</b>
              </div>
            </div>
          </div>

          <!-- Allergen Warning Badges -->
          <div style="margin-bottom:16px;">
            <b style="font-size:0.8rem;color:var(--glass-text-secondary);text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:6px;">Allergen Warning &amp; Dietary Tags</b>
            <div id="inspectAllergenTags" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
          </div>

          <!-- Full Ingredients List -->
          <div style="margin-bottom:20px;">
            <b style="font-size:0.8rem;color:var(--glass-text-secondary);text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:4px;">Full Ingredient Declaration</b>
            <p id="inspectIngredientsText" style="margin:0;font-size:0.78rem;color:var(--glass-text-secondary);line-height:1.4;background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;border:1px solid var(--glass-border);"></p>
          </div>

          <!-- Target Meal & Action Button: "Add to Today's Food Log" -->
          <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px;align-items:center;">
            <select id="inspectTargetMeal" style="padding:11px 12px;border-radius:10px;border:1px solid var(--border-color);background:rgba(255,255,255,0.06);color:var(--glass-text-primary);font-size:0.88rem;font-weight:700;">
              <option value="Snack" selected>Snack</option>
              <option value="Breakfast">Breakfast</option>
              <option value="Lunch">Lunch</option>
              <option value="Dinner">Dinner</option>
            </select>
            <button type="button" id="inspectAddToFoodLogBtn" class="solid-button" style="background:#10b981;padding:12px;font-weight:800;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 4px 12px rgba(16,185,129,0.3);cursor:pointer;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>
              <span>Add to Today's Food Log</span>
            </button>
          </div>

          <button type="button" id="inspectScanAnotherBtn" class="text-button" style="margin-top:12px;width:100%;text-align:center;font-size:0.82rem;color:var(--glass-text-secondary);">
            &larr; Scan or Lookup Another Product
          </button>
        </div>
      </div>
    `;

    // Bind Close
    const closeBtn = document.getElementById('closeBarcodeStudioBtn');
    if (closeBtn) {
      closeBtn.onclick = () => {
        const v = document.getElementById('barcodeVideo');
        if (v) stopScanner(v);
        if (typeof closeModal === 'function') closeModal('#barcodeScannerModal');
        modal.classList.remove('open');
        modal.classList.remove('active');
      };
    }

    // Close on escape or outside click
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const v = document.getElementById('barcodeVideo');
        if (v) stopScanner(v);
      }
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        const v = document.getElementById('barcodeVideo');
        if (v) stopScanner(v);
      }
    });

    // Tab Navigation
    const tabCam = document.getElementById('tabBarcodeCameraBtn');
    const tabManual = document.getElementById('tabBarcodeManualBtn');
    const camSec = document.getElementById('barcodeCameraSection');
    const manSec = document.getElementById('barcodeManualSection');
    const switchManualBtn = document.getElementById('switchToManualBarcodeBtn');

    function showCameraTab() {
      tabCam.classList.add('active');
      tabCam.style.borderColor = '#10b981';
      tabCam.style.color = '#10b981';
      tabManual.classList.remove('active');
      tabManual.style.borderColor = 'transparent';
      tabManual.style.color = 'var(--glass-text-secondary)';
      camSec.style.display = 'block';
      manSec.style.display = 'none';

      // Start camera
      const v = document.getElementById('barcodeVideo');
      if (v) {
        startScanner(v, handleDetectedBarcode).catch(() => {
          const msg = document.getElementById('barcodeStatusMsg');
          if (msg) msg.textContent = 'Camera not available. Use the manual numeric mode below.';
        });
      }
    }

    function showManualTab() {
      tabManual.classList.add('active');
      tabManual.style.borderColor = '#10b981';
      tabManual.style.color = '#10b981';
      tabCam.classList.remove('active');
      tabCam.style.borderColor = 'transparent';
      tabCam.style.color = 'var(--glass-text-secondary)';
      manSec.style.display = 'block';
      camSec.style.display = 'none';

      const v = document.getElementById('barcodeVideo');
      if (v) stopScanner(v);

      const inp = document.getElementById('manualBarcodeInput');
      if (inp) inp.focus();
    }

    if (tabCam) tabCam.onclick = showCameraTab;
    if (tabManual) tabManual.onclick = showManualTab;
    if (switchManualBtn) switchManualBtn.onclick = showManualTab;

    // Torch Toggle
    const torchBtn = document.getElementById('barcodeTorchToggleBtn');
    const torchText = document.getElementById('barcodeTorchText');
    if (torchBtn) {
      torchBtn.onclick = async () => {
        try {
          const on = await toggleTorch();
          if (torchText) torchText.textContent = on ? 'Torch: ON' : 'Torch: OFF';
          torchBtn.style.background = on ? '#10b981' : 'rgba(0,0,0,0.65)';
        } catch (err) {
          if (typeof toast === 'function') toast(err.message);
        }
      };
    }

    // Manual lookup button
    const submitBtn = document.getElementById('submitManualBarcodeBtn');
    const manualInput = document.getElementById('manualBarcodeInput');

    if (submitBtn) {
      submitBtn.onclick = () => {
        const val = manualInput ? manualInput.value.trim() : '';
        if (val) handleDetectedBarcode(val);
      };
    }

    if (manualInput) {
      manualInput.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = manualInput.value.trim();
          if (val) handleDetectedBarcode(val);
        }
      };
    }

    // Sample barcode chips
    modal.querySelectorAll('.sample-barcode-btn').forEach(btn => {
      btn.onclick = () => {
        const code = btn.getAttribute('data-code');
        if (manualInput) manualInput.value = code;
        handleDetectedBarcode(code);
      };
    });

    // Scan another button
    const scanAnotherBtn = document.getElementById('inspectScanAnotherBtn');
    if (scanAnotherBtn) {
      scanAnotherBtn.onclick = () => {
        document.getElementById('barcodeScannerStage').style.display = 'block';
        document.getElementById('barcodeInspectionStage').style.display = 'none';
        showCameraTab();
      };
    }

    // Add to food log button
    const addToLogBtn = document.getElementById('inspectAddToFoodLogBtn');
    if (addToLogBtn) {
      addToLogBtn.onclick = () => {
        if (!activeProduct) return;
        const mealSel = document.getElementById('inspectTargetMeal');
        const mealName = mealSel ? mealSel.value : 'Snack';

        if (typeof store !== 'undefined') {
          const d = (typeof today === 'function') ? today() : ((window.today && typeof window.today === 'function') ? window.today() : new Date().toISOString().slice(0, 10));
          const log = store.get('log', {});
          log[d] = log[d] || [];
          log[d].push({
            meal: mealName,
            name: activeProduct.name,
            detail: `${activeProduct.brand} (${activeProduct.servingSize}) · ${activeProduct.protein}g P · ${activeProduct.carbs}g C`,
            portion: 100,
            k: activeProduct.calories,
            calories: activeProduct.calories,
            p: activeProduct.protein,
            c: activeProduct.carbs,
            f: activeProduct.fats,
            icon: '📦'
          });
          store.set('log', log);
          if (typeof renderFoodLog === 'function') renderFoodLog();
          if (typeof renderDashboard === 'function') renderDashboard();
          if (typeof toast === 'function') toast(`Added ${activeProduct.name} to ${mealName} (${activeProduct.calories} kcal)!`);
        }

        const v = document.getElementById('barcodeVideo');
        if (v) stopScanner(v);
        if (typeof closeModal === 'function') closeModal('#barcodeScannerModal');
      };
    }
  }

  async function handleDetectedBarcode(barcode) {
    const raw = String(barcode).trim();

    // Check if scanned code is a FitFuel Recipe Deep Link or ID (2D QR Code)
    let recipeId = null;
    if (raw.includes('recipe=')) {
      const match = raw.match(/recipe=([a-zA-Z0-9_\-]+)/);
      if (match) recipeId = match[1];
    } else if (raw.startsWith('rec_')) {
      recipeId = raw;
    }

    if (recipeId && window.FitFuelRecipeStudio && window.FitFuelRecipeStudio.RecipeVault) {
      const foundRecipe = window.FitFuelRecipeStudio.RecipeVault.getById(recipeId);
      if (foundRecipe) {
        const v = document.getElementById('barcodeVideo');
        if (v) stopScanner(v);
        if (typeof closeModal === 'function') closeModal('#barcodeScannerModal');
        const m = document.getElementById('barcodeScannerModal');
        if (m) {
          m.classList.remove('open');
          m.classList.remove('active');
        }
        if (typeof toast === 'function') toast(`Scanned Recipe QR: "${foundRecipe.title}"`);
        if (typeof window.FitFuelRecipeStudio.openRecipeDetailModal === 'function') {
          window.FitFuelRecipeStudio.openRecipeDetailModal(foundRecipe);
        }
        return;
      }
    }

    const statusEl = document.getElementById('barcodeStatusMsg');
    if (statusEl) statusEl.textContent = `Looking up product barcode ${barcode}...`;

    try {
      const product = await fetchProductByBarcode(barcode);
      if (product && product.notFound) {
        if (statusEl) statusEl.textContent = 'Product not found in Open Food Facts. Check the digits, or enter macros manually from the label.';
        if (typeof toast === 'function') toast('Product not found — no verified nutrition data for this barcode.');
        return;
      }
      activeProduct = product;
      renderProductInspectionDetails(product);
      if (statusEl) statusEl.textContent = '';
    } catch (err) {
      if (statusEl) statusEl.textContent = `Lookup error: ${err.message}`;
      if (typeof toast === 'function') toast(err.message);
    }
  }

  function renderProductInspectionDetails(product) {
    const scanStage = document.getElementById('barcodeScannerStage');
    const inspectStage = document.getElementById('barcodeInspectionStage');
    if (scanStage) scanStage.style.display = 'none';
    if (inspectStage) inspectStage.style.display = 'block';

    const v = document.getElementById('barcodeVideo');
    if (v) stopScanner(v);

    document.getElementById('inspectProductName').textContent = product.name;
    document.getElementById('inspectBrandBadge').textContent = product.brand.toUpperCase();
    document.getElementById('inspectServingBadge').textContent = `Serving Size: ${product.servingSize}`;
    document.getElementById('inspectBarcodeNumber').textContent = product.barcode;

    document.getElementById('inspectMfgDate').textContent = product.mfgDate;
    document.getElementById('inspectExpiryDate').textContent = product.expiryDate;

    document.getElementById('inspectCalories').textContent = `${product.calories} kcal`;
    document.getElementById('inspectProtein').textContent = `${product.protein}g`;
    document.getElementById('inspectCarbs').textContent = `${product.carbs}g`;
    document.getElementById('inspectFats').textContent = `${product.fats}g`;
    document.getElementById('inspectSugar').textContent = `${product.sugar || 0}g`;
    document.getElementById('inspectSodium').textContent = `${product.sodium || 0}mg`;

    // Allergens
    const allergenContainer = document.getElementById('inspectAllergenTags');
    if (allergenContainer) {
      allergenContainer.innerHTML = (product.allergens || []).map(a => {
        const isWarning = !a.toLowerCase().includes('free') && !a.toLowerCase().includes('no common');
        const bg = isWarning ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)';
        const border = isWarning ? 'rgba(239,68,68,0.25)' : 'rgba(16,185,129,0.25)';
        const color = isWarning ? '#dc2626' : '#10b981';
        return `<span style="font-size:0.75rem;padding:3px 8px;border-radius:6px;background:${bg};border:1px solid ${border};color:${color};font-weight:700;">${a}</span>`;
      }).join('');
    }

    document.getElementById('inspectIngredientsText').textContent = product.ingredients;
  }

  // Open Barcode Scanner entry point
  function openBarcodeScanner() {
    initBarcodeModalUI();
    const scanStage = document.getElementById('barcodeScannerStage');
    const inspectStage = document.getElementById('barcodeInspectionStage');
    if (scanStage) scanStage.style.display = 'block';
    if (inspectStage) inspectStage.style.display = 'none';

    if (typeof openModal === 'function') {
      openModal('#barcodeScannerModal');
    }
    const m = document.getElementById('barcodeScannerModal');
    if (m) {
      m.classList.add('open');
      m.classList.add('active');
    }

    const v = document.getElementById('barcodeVideo');
    if (v) {
      startScanner(v, handleDetectedBarcode).catch(() => {
        const msg = document.getElementById('barcodeStatusMsg');
        if (msg) msg.textContent = 'Camera not available. Use the manual numeric mode below.';
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.FitFuelBarcode = {
      fetchProductByBarcode,
      startScanner,
      stopScanner,
      toggleTorch,
      openScanner: openBarcodeScanner,
      hasNativeDetector: () => 'BarcodeDetector' in window,
      inspectProduct: renderProductInspectionDetails
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBarcodeModalUI);
    } else {
      initBarcodeModalUI();
    }
  }
})();
