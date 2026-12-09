    // Configure PDF.js worker
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    // =========================================================================
    // 1. CENTRALIZED DASHBOARD STATE  (numbers now come from the Flask API / database)
    // =========================================================================
    const dashboardState = {
      selectedCity: null,
      globalTotal: null,
      totalCases: 0,
      citiesCovered: 0,
      amountLost: 0,
      paymentRequestedCases: 0,
      scamTypes: [],
      platforms: [],
      victims: [],
      monthlyTrend: [],
      cityHotspots: [],
      recentCases: []
    };

    // Map geometry only (pin position on the 400x432 India outline + pin colour).
    // Case counts / top scam per city are loaded from the database.
    const CITY_GEO = {
      'Delhi':     { x: 138, y: 126, color: '#E11D48' },
      'Jaipur':    { x: 114, y: 152, color: '#D97706' },
      'Kolkata':   { x: 266, y: 208, color: '#DB2777' },
      'Mumbai':    { x: 82,  y: 248, color: '#1D4ED8' },
      'Pune':      { x: 96,  y: 268, color: '#059669' },
      'Hyderabad': { x: 154, y: 278, color: '#4F46E5' },
      'Bangalore': { x: 134, y: 332, color: '#0284C7' },
      'Chennai':   { x: 168, y: 330, color: '#7C3AED' }
    };

    function esc(value) {
      return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function applyDashboardData(d) {
      const k = d.kpis;
      dashboardState.totalCases = k.totalCases;
      dashboardState.citiesCovered = k.citiesCovered;
      dashboardState.amountLost = k.amountLost;
      dashboardState.paymentRequestedCases = k.paymentRequestedCases;
      if (!d.selectedCity) dashboardState.globalTotal = k.totalCases;
      dashboardState.scamTypes = d.scamTypes;
      dashboardState.platforms = d.platforms;
      dashboardState.victims = d.victims;
      dashboardState.monthlyTrend = d.monthlyTrend;
      dashboardState.recentCases = d.recentCases;
      dashboardState.allCities = d.cityHotspots;
      dashboardState.cityHotspots = d.cityHotspots
        .filter(h => CITY_GEO[h.city])
        .map(h => ({ ...h, ...CITY_GEO[h.city] }));
    }

    async function loadDashboard(city = dashboardState.selectedCity) {
      try {
        const res = await fetch('/api/dashboard' + (city ? '?city=' + encodeURIComponent(city) : ''));
        if (!res.ok) throw new Error('HTTP ' + res.status);
        applyDashboardData(await res.json());
        renderDashboard();
      } catch (err) {
        showToast('Backend not reachable', 'Start the Flask server with:  python app.py  then open http://127.0.0.1:5000');
      }
    }

    // Sample presets for 1-click testing in Detector tab
    const sampleOffers = {
      whatsapp: `URGENT HIRING!! Work From Home Part-Time Data Entry Job at Global Data Entry Hub (Delhi / Remote).
Earn ₹35,000 to ₹55,000 per month simply typing pages on your mobile!
No interview required. Immediate joining today!
Contact HR Priya on WhatsApp +91-9876543210 and pay ₹2,999 refundable registration & software fee via UPI to get your ID.`,
      email: `Dear Candidate,
Congratulations! Your resume has been shortlisted by TechSolve Pvt Ltd (Pune / Bangalore) for the position of Senior Operations Executive with CTC ₹9.5 LPA.
To release your official Offer Letter, please deposit ₹14,500 as refundable laptop insurance & background verification fee within 24 hours.
Reply to hr.techsolve.careers@gmail.com with payment screenshot.`,
      legit: `Hello,
Thank you for applying to the Software Engineer (Frontend) role at Infosys Limited, Bangalore.
We would like to invite you for a 45-minute technical interview with our engineering panel on Thursday at 11:00 AM via Microsoft Teams.
Please note: We never charge any fee at any stage of recruitment. Reach out to talent.acquisition@infosys.com for queries.`
    };

    let lastAnalysisResult = null;
    let currentInputMode = 'text';
    let extractedOcrText = '';
    let extractedPdfText = '';

    // =========================================================================
    // 2. NAVIGATION & UI SWITCHING
    // =========================================================================
    function switchTab(tabName) {
      const views = {
        dashboard: document.getElementById('viewDashboard'),
        detector: document.getElementById('viewDetector'),
        stack: document.getElementById('viewStack')
      };
      const buttons = {
        dashboard: document.getElementById('tabBtnDashboard'),
        detector: document.getElementById('tabBtnDetector'),
        stack: document.getElementById('tabBtnStack')
      };

      const activeClass = 'px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-white text-navy-950 shadow-sm cursor-pointer';
      const inactiveClass = 'px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 text-blue-100 hover:bg-white/10 hover:text-white cursor-pointer';

      Object.keys(views).forEach(key => {
        if (key === tabName) {
          views[key].classList.remove('hidden');
          buttons[key].className = activeClass;
        } else {
          views[key].classList.add('hidden');
          buttons[key].className = inactiveClass;
        }
      });

      if (tabName === 'dashboard') {
        renderDashboard();
      }
    }

    function toggleRightCardMode(mode) {
      const trendPanel = document.getElementById('monthlyTrendPanel');
      const patternPanel = document.getElementById('fraudPatternsPanel');
      const btnTrend = document.getElementById('btnViewTrend');
      const btnPatterns = document.getElementById('btnViewPatterns');
      const title = document.getElementById('trendCardTitle');
      const subtitle = document.getElementById('trendCardSubtitle');

      if (mode === 'trend') {
        trendPanel.classList.remove('hidden');
        patternPanel.classList.add('hidden');
        title.textContent = 'Monthly Trend of Cases';
        subtitle.textContent = 'Fraud reports received per month';
        btnTrend.className = 'px-2.5 py-1 rounded-lg bg-navy-950 text-white shadow-2xs cursor-pointer';
        btnPatterns.className = 'px-2.5 py-1 rounded-lg text-slate-700 hover:text-navy-950 cursor-pointer';
      } else {
        trendPanel.classList.add('hidden');
        patternPanel.classList.remove('hidden');
        title.textContent = 'Common Fraud Indicators';
        subtitle.textContent = 'Top 3 scammer tactics to watch out for';
        btnPatterns.className = 'px-2.5 py-1 rounded-lg bg-navy-950 text-white shadow-2xs cursor-pointer';
        btnTrend.className = 'px-2.5 py-1 rounded-lg text-slate-700 hover:text-navy-950 cursor-pointer';
      }
    }

    function switchInputMode(mode) {
      currentInputMode = mode;
      const panels = {
        text: document.getElementById('inputPanelText'),
        image: document.getElementById('inputPanelImage'),
        pdf: document.getElementById('inputPanelPdf')
      };
      const btns = {
        text: document.getElementById('modeBtnText'),
        image: document.getElementById('modeBtnImage'),
        pdf: document.getElementById('modeBtnPdf')
      };

      const activeBtn = 'py-2.5 px-2 rounded-xl text-xs font-bold bg-navy-950 text-white shadow-sm flex items-center justify-center gap-1.5 transition cursor-pointer';
      const inactiveBtn = 'py-2.5 px-2 rounded-xl text-xs font-bold text-slate-700 hover:text-navy-950 flex items-center justify-center gap-1.5 transition cursor-pointer';

      Object.keys(panels).forEach(k => {
        if (k === mode) {
          panels[k].classList.remove('hidden');
          btns[k].className = activeBtn;
        } else {
          panels[k].classList.add('hidden');
          btns[k].className = inactiveBtn;
        }
      });
    }

    function loadSample(type) {
      switchInputMode('text');
      document.getElementById('jobTextInput').value = sampleOffers[type];
      runFraudAnalysis();
    }

    function clearDetectorInput() {
      document.getElementById('jobTextInput').value = '';
      extractedOcrText = '';
      extractedPdfText = '';
      document.getElementById('imagePreviewContainer').classList.add('hidden');
      document.getElementById('pdfStatusBanner').classList.add('hidden');
      document.getElementById('resultEmptyState').classList.remove('hidden');
      document.getElementById('resultActiveState').classList.add('hidden');
    }

    // =========================================================================
    // 3. REAL CLIENT-SIDE OCR (TESSERACT.JS) & PDF EXTRACTION (PDF.JS)
    // =========================================================================
    async function handleImageUpload(event) {
      const file = event.target.files?.[0];
      if (!file) return;

      const previewContainer = document.getElementById('imagePreviewContainer');
      const previewImg = document.getElementById('uploadedImagePreview');
      const statusBanner = document.getElementById('ocrStatusBanner');
      const statusText = document.getElementById('ocrStatusText');

      previewImg.src = URL.createObjectURL(file);
      previewContainer.classList.remove('hidden');
      statusBanner.className = 'flex items-center gap-2 text-xs font-semibold text-royal-800 bg-royal-50 px-3 py-2 rounded-xl border border-royal-200';
      statusText.innerHTML = 'Running Tesseract OCR on screenshot... please wait';

      try {
        const result = await Tesseract.recognize(file, 'eng');
        extractedOcrText = (result.data.text || '').trim();
        if (extractedOcrText.length > 10) {
          statusBanner.className = 'flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200';
          statusText.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-600"></i> Extracted ${extractedOcrText.length} characters from image!`;
          runFraudAnalysis();
        } else {
          statusBanner.className = 'flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200';
          statusText.innerHTML = 'Low text detected in screenshot. Try a clearer image or paste text.';
        }
      } catch (err) {
        statusBanner.className = 'flex items-center gap-2 text-xs font-semibold text-rose-800 bg-rose-50 px-3 py-2 rounded-xl border border-rose-200';
        statusText.innerHTML = 'Could not read image text. Please try another screenshot.';
      }
    }

    async function handlePdfUpload(event) {
      const file = event.target.files?.[0];
      if (!file) return;

      const statusBanner = document.getElementById('pdfStatusBanner');
      const statusText = document.getElementById('pdfStatusText');
      statusBanner.classList.remove('hidden');
      statusText.textContent = `Reading "${file.name}"...`;

      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let i = 1; i <= Math.min(pdf.numPages, 5); i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          fullText += content.items.map(item => item.str).join(' ') + '\n';
        }
        extractedPdfText = fullText.trim();
        statusText.textContent = `Extracted ${pdf.numPages} page(s) from "${file.name}"`;
        if (extractedPdfText.length > 10) {
          runFraudAnalysis();
        }
      } catch (err) {
        statusText.textContent = 'Error reading PDF file. Please ensure it is a valid text PDF.';
      }
    }

    // =========================================================================
    // 4. AI FRAUD ANALYSIS  (text -> Flask /api/analyze -> ML model + rule engine)
    // =========================================================================
    let analysisBusy = false;

    async function runFraudAnalysis() {
      let rawText = '';
      if (currentInputMode === 'text') rawText = document.getElementById('jobTextInput').value.trim();
      else if (currentInputMode === 'image') rawText = extractedOcrText;
      else if (currentInputMode === 'pdf') rawText = extractedPdfText;

      if (!rawText || rawText.length < 10) {
        showToast('Input Required', 'Please paste a job message, upload a screenshot, or attach a PDF first.');
        return;
      }
      if (analysisBusy) return;
      analysisBusy = true;

      const btn = document.getElementById('analyzeJobBtn');
      const originalBtn = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Analyzing...</span>';

      try {
        const fd = new FormData();
        fd.append('text', rawText);
        const res = await fetch('/api/analyze', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Analysis failed');
        renderAnalysisResult(data, rawText);
      } catch (err) {
        const offline = err instanceof TypeError;
        showToast('Analysis failed', offline ? 'Cannot reach the Flask backend. Start it with:  python app.py' : err.message);
      } finally {
        analysisBusy = false;
        btn.disabled = false;
        btn.innerHTML = originalBtn;
      }
    }

    function renderAnalysisResult(data, rawText) {
      const riskScore = data.risk_score;
      const ent = data.entities;
      lastAnalysisResult = {
        riskScore,
        city: ent.city,
        company: ent.company,
        type: ent.scam_type,
        platform: ent.platform,
        amount: data.amount,
        reasonSummary: data.reasons.map(r => r.desc).join(' ')
      };

      document.getElementById('resultEmptyState').classList.add('hidden');
      document.getElementById('resultActiveState').classList.remove('hidden');

      const circle = document.getElementById('gaugeProgressCircle');
      const circumference = 263.89;
      circle.style.strokeDashoffset = circumference - (riskScore / 100) * circumference;

      const badge = document.getElementById('verdictBadge');
      const badgeText = document.getElementById('verdictBadgeText');
      const headline = document.getElementById('verdictHeadline');
      const summary = document.getElementById('verdictSummaryText');

      if (riskScore >= 65) {
        circle.style.stroke = '#E11D48';
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-200';
        badgeText.textContent = 'HIGH FRAUD RISK';
        headline.textContent = 'Warning: Very likely a job scam';
        summary.textContent = 'Do NOT pay any registration fee or share Aadhaar/PAN copies. Report and block the sender.';
      } else if (riskScore >= 40) {
        circle.style.stroke = '#D97706';
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800 border border-amber-200';
        badgeText.textContent = 'SUSPICIOUS';
        headline.textContent = 'Proceed with caution — verify recruiter';
        summary.textContent = 'Some details look unverified. Confirm this role directly on the company’s official website.';
      } else {
        circle.style.stroke = '#059669';
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200';
        badgeText.textContent = 'LIKELY AUTHENTIC';
        headline.textContent = 'Looks like a standard recruitment message';
        summary.textContent = 'No upfront payment demands or common scam bait detected. Still stay alert during interviews.';
      }

      document.getElementById('riskScoreValue').textContent = `${riskScore}%`;
      document.getElementById('autoCompanyTag').textContent = ent.company;
      document.getElementById('autoCityTag').textContent = ent.city;
      document.getElementById('autoTypeTag').textContent = ent.scam_type;

      document.getElementById('explanationReasonsList').innerHTML = data.reasons.map(r => {
        const cfg = r.type === 'danger'
          ? { box: 'bg-rose-50 border-rose-200 text-rose-900', icon: 'fa-circle-xmark text-rose-600' }
          : r.type === 'warning'
            ? { box: 'bg-amber-50 border-amber-200 text-amber-900', icon: 'fa-triangle-exclamation text-amber-600' }
            : { box: 'bg-emerald-50 border-emerald-200 text-emerald-900', icon: 'fa-circle-check text-emerald-600' };
        return `
          <li class="p-2.5 rounded-xl border ${cfg.box} flex items-start gap-2.5">
            <i class="fa-solid ${cfg.icon} mt-0.5"></i>
            <div>
              <span class="font-extrabold block">${esc(r.title)}</span>
              <span class="text-[11px] opacity-90">${esc(r.desc)}</span>
            </div>
          </li>`;
      }).join('');

      let escapedText = esc(rawText);
      const highlight = (list, cls) => list.forEach(kw => {
        const regex = new RegExp(`(${esc(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        escapedText = escapedText.replace(regex, `<mark class="${cls} font-bold px-1 rounded">$1</mark>`);
      });
      highlight(data.red_keywords, 'bg-rose-200/80 text-rose-950');
      highlight(data.green_keywords, 'bg-emerald-200/80 text-emerald-950');
      document.getElementById('highlightedTextPreview').innerHTML = escapedText;

      const logBtn = document.getElementById('logToDashboardBtn');
      logBtn.disabled = false;
      logBtn.className = 'w-full sm:w-auto px-4 py-2.5 rounded-xl bg-navy-950 hover:bg-royal-700 text-white text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer';
      logBtn.innerHTML = '<i class="fa-solid fa-plus-circle text-sky-300"></i><span>Add Report to Dashboard</span>';
    }

    async function logCurrentCaseToDashboard() {
      if (!lastAnalysisResult) return;
      const r = lastAnalysisResult;
      const logBtn = document.getElementById('logToDashboardBtn');
      logBtn.disabled = true;

      try {
        const res = await fetch('/api/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city: r.city, company: r.company, type: r.type, platform: r.platform,
            amount: r.amount, risk: r.riskScore, reason: r.reasonSummary
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save report');

        await loadDashboard();   // refresh KPIs, charts, map and table from the database

        logBtn.className = 'w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2';
        logBtn.innerHTML = '<i class="fa-solid fa-check"></i><span>Added to Dashboard</span>';
        showToast('Report Added!', `${r.company} (${r.city}) is now saved and live on the Fraud Dashboard.`);
      } catch (err) {
        logBtn.disabled = false;
        showToast('Could not save report', err.message);
      }
    }

    // =========================================================================
    // 5. EXACT REFERENCE SILHOUETTE VECTOR INDIA MAP (CRISP WHITE + NAVY THEME)
    // =========================================================================
    function renderIndiaMap() {
      const container = document.getElementById('indiaMapCanvas');
      if (!container) return;

      // Exact vector outline traced directly from the user's reference India silhouette
      const exactIndiaOutlinePath = `
        M 118,16
        C 127,13 138,16 144,23
        C 148,28 156,28 164,27
        C 172,26 177,31 175,38
        C 172,44 166,47 166,53
        C 167,58 164,63 157,64
        C 150,65 147,70 152,75
        C 158,80 165,86 170,94
        C 176,102 183,108 189,113
        C 192,118 189,124 184,126
        C 188,133 197,139 208,143
        C 220,147 232,150 245,153
        C 256,155 267,156 277,152
        C 281,148 281,142 285,141
        C 290,141 292,147 291,152
        C 297,153 305,151 314,151
        C 322,151 328,147 327,140
        C 326,135 331,134 335,135
        C 340,136 344,132 346,126
        C 349,120 356,118 362,115
        C 368,112 375,112 381,116
        C 387,120 390,126 385,131
        C 380,135 375,138 375,144
        C 375,150 370,156 368,163
        C 366,170 364,177 360,183
        C 356,188 355,196 355,204
        C 355,211 350,213 347,207
        C 345,201 345,193 342,188
        C 338,184 334,187 332,193
        C 330,197 325,195 325,189
        C 325,182 328,175 323,172
        C 316,170 307,172 299,170
        C 292,168 286,163 282,168
        C 280,173 286,177 289,182
        C 291,188 286,193 280,195
        C 275,197 273,204 273,212
        C 272,218 266,220 260,219
        C 254,218 249,224 245,231
        C 239,240 231,248 221,255
        C 210,263 200,271 190,279
        C 182,286 177,295 174,305
        C 172,315 171,326 171,337
        C 171,346 167,354 161,360
        C 156,366 155,374 157,382
        C 158,389 154,394 148,395
        C 143,396 142,402 138,404
        C 133,405 131,409 130,414
        C 128,420 120,422 113,419
        C 106,416 101,409 98,400
        C 94,388 90,375 84,363
        C 78,351 73,337 69,322
        C 65,305 62,288 60,270
        C 58,252 57,235 55,220
        C 53,213 49,212 45,218
        C 41,224 33,225 27,220
        C 21,215 18,208 22,202
        C 25,198 22,193 16,191
        C 10,189 6,184 8,179
        C 10,174 17,174 23,176
        C 28,177 31,173 29,168
        C 28,163 33,159 40,159
        C 47,159 53,155 57,149
        C 62,142 69,136 77,130
        C 84,124 89,117 92,109
        C 94,102 99,97 105,94
        C 109,92 108,87 102,85
        C 95,82 89,77 88,69
        C 87,62 91,55 91,48
        C 91,42 84,39 80,34
        C 77,29 81,22 89,20
        C 98,18 109,18 118,16 Z
      `;

      let hotspotsSvg = '';
      dashboardState.cityHotspots.forEach(spot => {
        const radius = Math.max(7.5, Math.min(14.5, spot.count * 0.78));
        const isSelected = dashboardState.selectedCity === spot.city;
        const activeFill = isSelected ? '#E11D48' : spot.color;

        hotspotsSvg += `
          <g class="cursor-pointer group"
             onmouseenter="showMapTooltip(event, '${spot.city}', ${spot.count}, '${spot.topScam}', ${spot.x}, ${spot.y}, ${radius})"
             onmouseleave="hideMapTooltip()"
             onclick="filterByCity('${spot.city}')">
            <circle cx="${spot.x}" cy="${spot.y}" r="${radius + 3.5}" fill="${activeFill}" class="pulse-ring"></circle>
            <circle cx="${spot.x}" cy="${spot.y}" r="${radius}" fill="${activeFill}" stroke="#FFFFFF" stroke-width="2.2"></circle>
            <text x="${spot.x}" y="${spot.y + 3.4}" text-anchor="middle" fill="#FFFFFF" font-size="9.5" font-weight="800" font-family="Inter, sans-serif">${spot.count}</text>
            <text x="${spot.x}" y="${spot.y + radius + 12}" text-anchor="middle" fill="#0F172A" font-size="10.5" font-weight="800" font-family="Inter, sans-serif" style="paint-order: stroke; stroke: #FFFFFF; stroke-width: 3px; stroke-linejoin: round;">${spot.city}</text>
          </g>
        `;
      });

      container.innerHTML = `
        <svg viewBox="0 0 400 432" class="w-full h-full max-h-[355px] overflow-visible select-none">
          <defs>
            <linearGradient id="iceBlueIndiaFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#DBEAFE" />
              <stop offset="55%" stop-color="#EFF6FF" />
              <stop offset="100%" stop-color="#BFDBFE" />
            </linearGradient>
            <filter id="softMapShadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#1E3A8A" flood-opacity="0.16" />
            </filter>
            <pattern id="lightGeoGrid" width="22" height="22" patternUnits="userSpaceOnUse">
              <path d="M 22 0 L 0 0 0 22" fill="none" stroke="rgba(37, 99, 235, 0.08)" stroke-width="0.75" />
            </pattern>
          </defs>

          <!-- Subtle light-blue coordinate grid backdrop -->
          <rect x="4" y="4" width="392" height="424" rx="18" fill="url(#lightGeoGrid)" />

          <!-- Exact India Silhouette Vector Path -->
          <path d="${exactIndiaOutlinePath}"
                fill="url(#iceBlueIndiaFill)"
                stroke="#0F172A"
                stroke-width="2.6"
                stroke-linejoin="round"
                stroke-linecap="round"
                filter="url(#softMapShadow)" />

          <!-- Interactive City Hotspots -->
          ${hotspotsSvg}
        </svg>
      `;
    }

    function showMapTooltip(event, city, count, topScam, svgX, svgY, radius) {
      const tooltip = document.getElementById('mapTooltip');
      const wrapper = document.getElementById('indiaMapWrapper');
      if (!tooltip || !wrapper) return;

      document.getElementById('tooltipCityName').textContent = `${city}, India`;
      document.getElementById('tooltipCaseCount').textContent = `${count} Scam Cases Reported`;
      document.getElementById('tooltipTopScam').textContent = `Main Scam: ${topScam}`;
      tooltip.classList.remove('hidden');

      const wRect = wrapper.getBoundingClientRect();
      const pxX = (svgX / 400) * wRect.width;
      const pxY = (svgY / 432) * wRect.height;

      tooltip.style.left = `${Math.min(wRect.width - 185, Math.max(8, pxX - 85))}px`;
      tooltip.style.top = `${Math.max(6, pxY - radius - 86)}px`;
    }

    function hideMapTooltip() {
      const tooltip = document.getElementById('mapTooltip');
      if (tooltip) tooltip.classList.add('hidden');
    }

    function filterByCity(cityName) {
      if (dashboardState.selectedCity === cityName) {
        clearDashboardFilter();
        return;
      }
      dashboardState.selectedCity = cityName;
      document.getElementById('activeFilterBadge').classList.remove('hidden');
      document.getElementById('activeFilterLabel').textContent = `City: ${cityName}`;
      document.getElementById('resetMapBtn').classList.remove('hidden');
      loadDashboard(cityName);
    }

    function clearDashboardFilter() {
      dashboardState.selectedCity = null;
      document.getElementById('activeFilterBadge').classList.add('hidden');
      document.getElementById('resetMapBtn').classList.add('hidden');
      loadDashboard(null);
    }

    // =========================================================================
    // 6. PLOTLY CHARTS ON CRISP WHITE BACKGROUNDS & DASHBOARD RENDERING
    // =========================================================================
    function updateTakeaway() {
      const d = dashboardState;
      const total = Math.max(1, d.totalCases);
      const payPct = Math.round((d.paymentRequestedCases / total) * 100);
      const topPlatform = d.platforms.length ? d.platforms[0].label : 'WhatsApp';
      const atRisk = d.victims
        .filter(v => v.label === 'Job Seekers' || v.label === 'Students')
        .reduce((sum, v) => sum + v.count, 0);
      const victimPct = Math.round((atRisk / total) * 100);
      document.getElementById('tkPaymentPct').textContent = payPct;
      document.getElementById('tkTopPlatform').textContent = topPlatform;
      document.getElementById('tkVictimPct').textContent = victimPct;

      const hubs = [...(d.allCities || [])].slice(0, 3).map(c => c.city).join(', ');
      document.getElementById('kpiTopHubs').textContent = 'Top hubs: ' + (hubs || '–');
    }

    function renderDashboard() {
      const d = dashboardState;
      const paymentPct = Math.round((d.paymentRequestedCases / Math.max(1, d.totalCases)) * 100);

      document.getElementById('kpiTotalCases').textContent = d.totalCases;
      document.getElementById('kpiCitiesCovered').textContent = d.citiesCovered;
      document.getElementById('kpiAmountLost').textContent = `₹${d.amountLost.toLocaleString('en-IN')}`;
      document.getElementById('kpiPaymentCount').textContent = d.paymentRequestedCases;
      document.getElementById('kpiPaymentPct').textContent = `${paymentPct}%`;
      document.getElementById('navCaseBadge').textContent = d.globalTotal ?? d.totalCases;
      updateTakeaway();

      const plotConfig = { displayModeBar: false, responsive: true };

      // 1. Horizontal Bar: Top Scam Types (Royal-to-Sky Blue Palette on White)
      const sortedScams = [...dashboardState.scamTypes].reverse();
      Plotly.newPlot('chartTopScamTypes', [{
        type: 'bar',
        orientation: 'h',
        x: sortedScams.map(s => s.count),
        y: sortedScams.map(s => s.label),
        text: sortedScams.map(s => ` ${s.count}`),
        textposition: 'outside',
        textfont: { family: 'Inter, sans-serif', size: 12, color: '#0F172A', weight: 700 },
        marker: {
          color: ['#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8', '#0F296B'],
          line: { width: 0 }
        },
        hovertemplate: '<b>%{y}</b><br>Cases: %{x}<extra></extra>'
      }], {
        margin: { l: 128, r: 34, t: 8, b: 18 },
        paper_bgcolor: '#FFFFFF',
        plot_bgcolor: '#FFFFFF',
        xaxis: { visible: false, range: [0, Math.max(...sortedScams.map(s => s.count)) * 1.24] },
        yaxis: { tickfont: { family: 'Inter, sans-serif', size: 11.5, color: '#1E293B' } }
      }, plotConfig);

      // 2. Donut/Pie Chart: Victim Type Breakdown on Crisp White
      Plotly.newPlot('chartVictimBreakdown', [{
        type: 'pie',
        hole: 0.44,
        labels: dashboardState.victims.map(v => v.label),
        values: dashboardState.victims.map(v => v.count),
        textinfo: 'percent',
        textfont: { family: 'Inter, sans-serif', size: 12, color: '#FFFFFF', weight: 700 },
        marker: {
          colors: ['#0F296B', '#2563EB', '#0284C7', '#6366F1'],
          line: { color: '#FFFFFF', width: 2.5 }
        },
        hovertemplate: '<b>%{label}</b><br>Share: %{percent}<extra></extra>'
      }], {
        margin: { l: 10, r: 10, t: 10, b: 10 },
        paper_bgcolor: '#FFFFFF',
        showlegend: true,
        legend: {
          orientation: 'v',
          x: 1.0,
          y: 0.5,
          font: { family: 'Inter, sans-serif', size: 11.5, color: '#0F172A' }
        }
      }, plotConfig);

      // 3. Horizontal Bar: Common Platforms Used on Crisp White
      const sortedPlatforms = [...dashboardState.platforms].reverse();
      Plotly.newPlot('chartPlatformsUsed', [{
        type: 'bar',
        orientation: 'h',
        x: sortedPlatforms.map(p => p.count),
        y: sortedPlatforms.map(p => p.label),
        text: sortedPlatforms.map(p => ` ${p.count}`),
        textposition: 'outside',
        textfont: { family: 'Inter, sans-serif', size: 12, color: '#0F172A', weight: 700 },
        marker: {
          color: ['#38BDF8', '#0284C7', '#1D4ED8', '#0F296B']
        },
        hovertemplate: '<b>%{y}</b><br>Scam Reports: %{x}<extra></extra>'
      }], {
        margin: { l: 82, r: 34, t: 8, b: 16 },
        paper_bgcolor: '#FFFFFF',
        plot_bgcolor: '#FFFFFF',
        xaxis: { visible: false, range: [0, Math.max(...sortedPlatforms.map(p => p.count)) * 1.25] },
        yaxis: { tickfont: { family: 'Inter, sans-serif', size: 12, color: '#1E293B' } }
      }, plotConfig);

      // 4. Line/Area Chart: Monthly Trend of Cases on Crisp White
      Plotly.newPlot('chartMonthlyTrend', [{
        type: 'scatter',
        mode: 'lines+markers',
        x: dashboardState.monthlyTrend.map(m => m.month),
        y: dashboardState.monthlyTrend.map(m => m.cases),
        fill: 'tozeroy',
        fillcolor: 'rgba(37, 99, 235, 0.12)',
        line: { color: '#1D4ED8', width: 3, shape: 'spline' },
        marker: { color: '#0F296B', size: 8, line: { color: '#FFFFFF', width: 2 } },
        hovertemplate: '<b>%{x}</b><br>Scam Cases: %{y}<extra></extra>'
      }], {
        margin: { l: 30, r: 14, t: 12, b: 28 },
        paper_bgcolor: '#FFFFFF',
        plot_bgcolor: '#FFFFFF',
        xaxis: {
          showgrid: false,
          tickfont: { family: 'Inter, sans-serif', size: 11, color: '#475569' }
        },
        yaxis: {
          gridcolor: '#F1F5F9',
          zeroline: false,
          tickfont: { family: 'Inter, sans-serif', size: 11, color: '#475569' }
        }
      }, plotConfig);

      // 5. Render Exact India Map & Recent Scam Cases Table
      renderIndiaMap();
      renderRecentCasesTable();
    }

    function renderRecentCasesTable() {
      const tbody = document.getElementById('recentCasesTableBody');
      const query = (document.getElementById('caseSearchInput')?.value || '').toLowerCase().trim();

      const filtered = dashboardState.recentCases.filter(row => {
        const matchesCity = !dashboardState.selectedCity || row.city.toLowerCase() === dashboardState.selectedCity.toLowerCase();
        const matchesQuery = !query ||
          row.company.toLowerCase().includes(query) ||
          row.city.toLowerCase().includes(query) ||
          row.type.toLowerCase().includes(query) ||
          row.platform.toLowerCase().includes(query);
        return matchesCity && matchesQuery;
      });

      if (filtered.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" class="py-8 text-center text-xs sm:text-sm text-slate-500 bg-white">
              No scam reports match your current filter. Click <strong class="text-royal-700">"Show All"</strong> to reset filters.
            </td>
          </tr>`;
        return;
      }

      tbody.innerHTML = filtered.map((row, idx) => {
        const riskBadge = row.risk >= 85
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : row.risk >= 60
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200';

        return `
          <tr onclick="openCaseModal(${idx})" class="${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-royal-50/80 transition cursor-pointer">
            <td class="py-3 px-4 font-medium text-slate-600 whitespace-nowrap">${row.date}</td>
            <td class="py-3 px-4 font-bold text-navy-950">
              <i class="fa-solid fa-location-dot text-royal-600 mr-1.5 text-xs"></i>${esc(row.city)}
            </td>
            <td class="py-3 px-4 font-semibold text-slate-800">${esc(row.company)}</td>
            <td class="py-3 px-4">
              <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-royal-50 text-royal-800 border border-royal-100">
                ${esc(row.type)}
              </span>
            </td>
            <td class="py-3 px-4 text-slate-600 font-medium">${esc(row.platform)}</td>
            <td class="py-3 px-4 text-center">
              <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${riskBadge}">
                ${row.risk}%
              </span>
            </td>
            <td class="py-3 px-4 text-right">
              <button type="button" class="text-xs font-bold text-royal-700 hover:text-navy-950 underline">
                Why Flagged?
              </button>
            </td>
          </tr>
        `;
      }).join('');

      window._currentFilteredCases = filtered;
    }

    function openCaseModal(index) {
      const row = (window._currentFilteredCases || dashboardState.recentCases)[index];
      if (!row) return;
      document.getElementById('modalCompanyTitle').textContent = row.company;
      document.getElementById('modalCity').textContent = row.city;
      document.getElementById('modalPlatform').textContent = row.platform;
      document.getElementById('modalRisk').textContent = `${row.risk}% Fraud Risk`;
      document.getElementById('modalReasonText').textContent = row.reason;
      document.getElementById('caseDetailModal').classList.remove('hidden');
    }

    function closeCaseModal() {
      document.getElementById('caseDetailModal').classList.add('hidden');
    }

    // =========================================================================
    // 7. UTILITIES (TOAST & CLIPBOARD)
    // =========================================================================
    let toastTimer = null;
    function showToast(title, message) {
      const banner = document.getElementById('toastBanner');
      document.getElementById('toastTitle').textContent = title;
      document.getElementById('toastMessage').textContent = message;
      banner.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        banner.classList.add('hidden');
      }, 4200);
    }

    function copyCodeBlock(elementId, label) {
      const codeEl = document.getElementById(elementId);
      if (!codeEl) return;
      const tempArea = document.createElement('textarea');
      tempArea.value = codeEl.innerText;
      document.body.appendChild(tempArea);
      tempArea.select();
      document.execCommand('copy');
      document.body.removeChild(tempArea);
      showToast('Copied!', `${label} copied to your clipboard.`);
    }

    window.addEventListener('DOMContentLoaded', () => {
      loadDashboard();
      document.getElementById('jobTextInput').value = sampleOffers.whatsapp;
    });
  
