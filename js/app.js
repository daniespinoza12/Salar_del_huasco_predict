/* =========================================================================
   Salar del Huasco · Lógica principal de la aplicación web
   ========================================================================= */

(function () {
  'use strict';

  /* ----------------------------- Estado --------------------------------- */
  const state = {
    sat: 'landsat',          // 'landsat' | 'sentinel2'
    tab: 'model',
    varKey: 'SO4_p4',
    modelType: 'puntual',    // sincronizado con agg: 'single' -> 'puntual', 'season' -> 'estacional'
    modelVars: 'best',       // 'best' | '3' | '4'
    agg: 'single',           // 'single' | 'season'
    lastOpt: null,           // último modelo optimizado con Figura 4
    scenes: [],              // resultados STAC
    selectedSceneId: null,   // escena elegida en modo único
    rasterCache: new Map(),  // cacheKey -> { width, height, bbox, bands: {B1..B7, QA}, scenesUsed }
    currentRasters: [],      // lista de 1 o 2 rasters activos (ej. [salar, collacagua])
    currentGrids: [],        // lista paralela de Float32Array (o vacía si RGB)
    currentMin: 0,
    currentMax: 1,
    currentCanvases: [],
    overlays: [],
    clickedLatLng: { lat: -20.28300, lon: -68.89000, label: 'Ermitaño' },
    tsChart: null,
    valChart: null,
    tsData: null,
    tsBandCache: new Map(), // cacheKey -> { labels, points, bandsMatrix }
  };

  /* --------------------------- Referencias DOM --------------------------- */
  const $ = id => document.getElementById(id);
  const el = {
    sidebar: $('sidebar'),
    btnToggleSidebar: $('btnToggleSidebar'),
    btnAbout: $('btnAbout'),
    aboutModal: $('aboutModal'),
    btnAboutClose: $('btnAboutClose'),
    btnOpt: $('btnOpt'),
    optModal: $('optModal'),
    btnOptClose: $('btnOptClose'),
    optProp: $('optProp'),
    optSat: $('optSat'),
    optMode: $('optMode'),
    optK: $('optK'),
    optVif: $('optVif'),
    optDist: $('optDist'),
    btnOptRun: $('btnOptRun'),
    btnOptApply: $('btnOptApply'),
    optResult: $('optResult'),
    segSat: $('segSat'),
    landsatPlatforms: $('landsatPlatforms'),
    inpDate: $('inpDate'),
    chipToday: $('chipToday'),
    chkL9: $('chkL9'),
    chkL8: $('chkL8'),
    rngCloud: $('rngCloud'),
    lblCloud: $('lblCloud'),
    segAgg: $('segAgg'),
    aggHint: $('aggHint'),
    sceneList: $('sceneList'),
    varTabs: $('varTabs'),
    modelFilters: $('modelFilters'),
    segModelVars: $('segModelVars'),
    lblPropMode: $('lblPropMode'),
    selVar: $('selVar'),
    varInfo: $('varInfo'),
    valBox: $('valBox'),
    valTitle: $('valTitle'),
    valChart: $('valChart'),
    btnValPNG: $('btnValPNG'),
    selDomain: $('selDomain'),
    selCmap: $('selCmap'),
    selStretch: $('selStretch'),
    manualRange: $('manualRange'),
    inpMin: $('inpMin'),
    inpMax: $('inpMax'),
    rngOpacity: $('rngOpacity'),
    lblOpacity: $('lblOpacity'),
    chkReverse: $('chkReverse'),
    chkWater: $('chkWater'),
    chkClouds: $('chkClouds'),
    chkPoints: $('chkPoints'),
    chkSalarShp: $('chkSalarShp'),
    chkCuencaShp: $('chkCuencaShp'),
    btnRun: $('btnRun'),
    status: $('status'),
    statsCard: $('statsCard'),
    statsBox: $('statsBox'),
    histCanvas: $('histCanvas'),
    btnPNG: $('btnPNG'),
    btnTIF: $('btnTIF'),
    btnCSV: $('btnCSV'),
    pixelCard: $('pixelCard'),
    pixelCoords: $('pixelCoords'),
    pixelTable: $('pixelTable'),
    loader: $('loader'),
    loaderText: $('loaderText'),
    tsPanel: $('tsPanel'),
    tsTitle: $('tsTitle'),
    tsSub: $('tsSub'),
    tsFrom: $('tsFrom'),
    tsTo: $('tsTo'),
    tsVar: $('tsVar'),
    tsWhere: $('tsWhere'),
    btnTsRun: $('btnTsRun'),
    btnTsCsv: $('btnTsCsv'),
    btnTsClose: $('btnTsClose'),
    btnTsOpen: $('btnTsOpen'),
    tsChart: $('tsChart'),
  };

  /* ---------------------------- Mapa Leaflet ----------------------------- */
  const map = L.map('map', {
    center: [-20.295, -68.845],
    zoom: 12,
    zoomControl: true,
    preferCanvas: true,
  });

  const baseSat = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles © Esri', maxZoom: 18 }
  ).addTo(map);

  const baseTopo = L.tileLayer(
    'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    { attribution: '© OpenTopoMap (CC-BY-SA)', maxZoom: 17 }
  );

  const baseOSM = L.tileLayer(
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    { attribution: '© OpenStreetMap', maxZoom: 19 }
  );

  const pointsLayer = L.layerGroup().addTo(map);
  const salarShpLayer = L.layerGroup().addTo(map);
  const cuencaShpLayer = L.layerGroup().addTo(map);
  const clickMarkerLayer = L.layerGroup().addTo(map);

  L.control.layers(
    { 'Satélite (Esri)': baseSat, 'Topográfico': baseTopo, 'OpenStreetMap': baseOSM },
    {
      'Puntos de muestreo': pointsLayer,
      'Límite Salar (SHP)': salarShpLayer,
      'Límite Cuenca (SHP)': cuencaShpLayer,
    },
    { position: 'topright' }
  ).addTo(map);

  async function loadShapefileLayers() {
    try {
      const [rSalar, rCuenca] = await Promise.all([
        fetch('data/salar_huasco.geojson'),
        fetch('data/cuenca_salar_huasco.geojson'),
      ]);
      if (rSalar.ok) {
        const gj = await rSalar.json();
        L.geoJSON(gj, {
          interactive: false,
          style: { color: '#ffffff', weight: 2.2, opacity: 0.95, fill: false },
        }).addTo(salarShpLayer);
      }
      if (rCuenca.ok) {
        const gj = await rCuenca.json();
        L.geoJSON(gj, {
          interactive: false,
          style: { color: '#38bdf8', weight: 2, opacity: 0.9, dashArray: '7 5', fill: false },
        }).addTo(cuencaShpLayer);
      }
    } catch (e) {
      console.warn('Error cargando capas SHP:', e);
    }
  }
  loadShapefileLayers();

  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

  // Control de leyenda dinámico
  const legendControl = L.control({ position: 'bottomleft' });
  let legendDiv = null;
  legendControl.onAdd = function () {
    legendDiv = L.DomUtil.create('div', 'legend-box');
    legendDiv.style.display = 'none';
    L.DomEvent.disableClickPropagation(legendDiv);
    return legendDiv;
  };
  legendControl.addTo(map);

  /* ------------------------- Puntos de muestreo -------------------------- */
  function drawSamplePoints() {
    pointsLayer.clearLayers();
    for (const p of SAMPLE_POINTS) {
      const isCal = p.type === 'cal';
      const icon = L.divIcon({
        className: 'sample-icon',
        html: isCal
          ? `<div style="width:11px;height:11px;background:#38bdf8;border:2px solid #0f172a;box-shadow:0 0 4px #000;"></div>`
          : `<div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:11px solid #fb7185;filter:drop-shadow(0 0 2px #000);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      const m = L.marker([p.lat, p.lon], { icon });
      m.bindTooltip(`${p.name} (${isCal ? 'Calibración' : 'Adicional jul-2025'})`, {
        direction: 'top',
        offset: [0, -6],
      });
      m.on('click', () => {
        inspectPoint(p.lat, p.lon, p.name);
      });
      m.addTo(pointsLayer);
    }
  }
  drawSamplePoints();

  /* ----------------------------- Helpers UI ------------------------------ */
  function setStatus(msg, cls = '') {
    el.status.textContent = msg;
    el.status.className = 'status' + (cls ? ' ' + cls : '');
  }

  function showLoader(show, text = 'Cargando…') {
    el.loader.hidden = !show;
    el.loaderText.textContent = text;
    el.btnRun.disabled = show;
  }

  function fmt(v, dec = 2) {
    if (v === null || v === undefined || !isFinite(v)) return '–';
    return Number(v).toLocaleString('es-CL', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(iso, days) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function seasonRange(iso) {
    const d = new Date(iso + 'T12:00:00Z');
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth(); // 0..11
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m + 2, 0));
    return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)];
  }

  /* ----------------------- Poblar selectores y modal --------------------- */
  function populateCmaps() {
    el.selCmap.innerHTML = '';
    for (const [k, label] of Object.entries(CMAP_LABELS)) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = label;
      el.selCmap.appendChild(opt);
    }
  }

  function populateVars(tab, preservePropCode = null) {
    state.tab = tab;
    el.modelFilters.hidden = tab !== 'model';
    el.selVar.innerHTML = '';

    if (tab === 'model') {
      const mMap = getModelsForSat(state.sat);
      const satLbl = state.sat === 'sentinel2' ? 'Sentinel-2' : 'Landsat 9';
      if (el.lblPropMode) {
        el.lblPropMode.textContent = state.modelType === 'estacional'
          ? `Propiedad biofísica · Estacionales (${satLbl})`
          : `Propiedad biofísica · Puntuales (${satLbl})`;
      }
      const extraCodes = new Set(['B', 'PSI', 'WSA', 'Pore', 'pH']);
      const gRepMain = document.createElement('optgroup');
      gRepMain.label = '★ Propiedades del informe · R² ≥ 0,60';
      const gRepExp = document.createElement('optgroup');
      gRepExp.label = 'Propiedades del informe · R² < 0,60';
      const gExtra = document.createElement('optgroup');
      gExtra.label = '+ Adicionales de terreno (no están en el informe)';
      let matchedKey = null;

      for (const [k, m] of Object.entries(mMap)) {
        if (m.type !== state.modelType) continue;
        if (state.modelVars === 'best' && !m.best) continue;
        if (state.modelVars === '3' && m.nvars !== 3) continue;
        if (state.modelVars === '4' && m.nvars !== 4) continue;
        const code = modelPropCode(k);
        const isExtra = extraCodes.has(code);
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = `${isExtra ? '[Extra] ' : ''}${m.name}  —  R² ${m.r2.toFixed(2).replace('.', ',')}`;
        if (preservePropCode && code === preservePropCode) matchedKey = k;
        if (isExtra) gExtra.appendChild(opt);
        else if (m.r2 >= 0.6) gRepMain.appendChild(opt);
        else gRepExp.appendChild(opt);
      }
      if (gRepMain.children.length) el.selVar.appendChild(gRepMain);
      if (gRepExp.children.length) el.selVar.appendChild(gRepExp);
      if (gExtra.children.length) el.selVar.appendChild(gExtra);
      if (matchedKey) el.selVar.value = matchedKey;
    } else if (tab === 'index') {
      const idxGroups = [
        ['Vegetación', ['NDVI', 'GNDVI', 'NDGI', 'SAVI', 'EVI']],
        ['Agua y humedad', ['NDWI', 'NDMI', 'NDTI', 'Indice_GVMI']],
        ['Salinidad y brillo', ['SI_1', 'SI_2', 'SI_3', 'SI_4', 'SI_5', 'NDSI', 'Indice_SI_Nuevo']],
        ['Mineralogía / Hierro', ['Indice_Fe2+', 'Indice_Fe3+', 'Indice_Simple']],
      ];
      for (const [label, keys] of idxGroups) {
        const og = document.createElement('optgroup');
        og.label = label;
        for (const k of keys) {
          const idx = INDICES[k];
          if (!idx) continue;
          const opt = document.createElement('option');
          opt.value = k;
          opt.textContent = `${idx.name}  —  ${idx.formula}`;
          og.appendChild(opt);
        }
        el.selVar.appendChild(og);
      }
    } else if (tab === 'band') {
      for (const [k, b] of Object.entries(BANDS)) {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = `${b.name} (${b.wl})`;
        el.selVar.appendChild(opt);
      }
    } else if (tab === 'rgb') {
      for (const [k, c] of Object.entries(COMPOSITES)) {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = c.name;
        el.selVar.appendChild(opt);
      }
    }

    state.varKey = el.selVar.value;
    syncDefaultCmap();
    updateVarInfo();
  }

  function syncDefaultCmap() {
    const info = varInfo(state.varKey, state.sat);
    if (info && info.cmap && CMAPS[info.cmap]) {
      el.selCmap.value = info.cmap;
    }
  }

  function updateExplainCard(info, varKey) {
    const card = $('explainCard');
    if (!card || !info || typeof getExplanation !== 'function') return;
    const exp = getExplanation(varKey);
    if (!exp) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    $('explainTitle').textContent = `¿Qué significa ${info.name}?`;
    $('explainSimple').textContent = exp.simple;
    $('explainHuasco').textContent = exp.huasco;
  }

  function updateVarInfo() {
    const info = varInfo(state.varKey, state.sat);
    if (!info) return;
    updateExplainCard(info, state.varKey);
    if (info.kind === 'model') {
      const matchAgg =
        (info.type === 'estacional' && state.agg === 'season') ||
        (info.type === 'puntual' && state.agg === 'single');
      const notes = [];
      if (!matchAgg) {
        notes.push(`Sugerido usar en modo "${info.type === 'estacional' ? 'Promedio trimestral' : 'Escena única'}".`);
      }
      if (info.r2 < 0.6) {
        notes.push('Modelo exploratorio (R² < 0,60): interpretar con cautela.');
      }
      const unitTxt = info.unit !== '–' ? ` ${info.unit}` : '';
      el.varInfo.innerHTML = `
        <div class="var-metrics">
          <div class="var-metric">
            <span class="mk">R²</span>
            <span class="mv ${info.r2 >= 0.6 ? 'ok' : 'warn'}">${fmt(info.r2, 3)}</span>
          </div>
          <div class="var-metric">
            <span class="mk">RMSE</span>
            <span class="mv">${fmt(info.rmse, info.rmse < 1 ? 3 : 2)}${unitTxt}</span>
          </div>
          <div class="var-metric">
            <span class="mk">Modelo</span>
            <span class="mv">${info.nvars} var · ${info.type === 'estacional' ? 'Estac.' : 'Punt.'}</span>
          </div>
        </div>
        <div class="var-eq-box">
          <div class="var-eq-label">Ecuación lineal (${info.unit})</div>
          <div class="eq">y = ${modelEquation(info, true)}</div>
        </div>
        ${notes.length ? `<div class="var-note">${notes.join(' ')}</div>` : ''}
      `;
      renderValidationChart(info, state.varKey);
    } else if (info.kind === 'index') {
      if (el.valBox) el.valBox.hidden = true;
      el.varInfo.innerHTML = `
        <div class="eq">${info.name} = ${info.formula}</div>
        <div>${info.desc}</div>
        <div class="muted">Fuente: ${info.ref}</div>
      `;
    } else if (info.kind === 'band') {
      if (el.valBox) el.valBox.hidden = true;
      el.varInfo.innerHTML = `
        <div><b>${info.name}</b> · Longitud de onda: ${info.wl}</div>
        <div class="muted">Reflectancia de superficie (${state.sat === 'sentinel2' ? 'Sentinel-2 L2A' : 'Landsat C2 L2'})</div>
      `;
    } else if (info.kind === 'rgb') {
      if (el.valBox) el.valBox.hidden = true;
      el.varInfo.innerHTML = `
        <div><b>${info.name}</b></div>
        <div class="muted">Composición RGB (estiramiento percentil 2–98 por canal)</div>
      `;
    }
  }

  function renderValidationChart(model, varKey) {
    if (!el.valBox || !el.valChart) return;
    const calTable = typeof CALIBRATION_BANDS !== 'undefined' && CALIBRATION_BANDS[state.sat] && CALIBRATION_BANDS[state.sat][model.type];
    if (!calTable) {
      el.valBox.hidden = true;
      return;
    }

    const prop = modelPropCode(varKey);
    const ptsJul = [];
    const ptsMay = [];
    const xs = [], ys = [];

    for (const [site, obsList] of Object.entries(OBSERVED_DATA)) {
      for (const obs of obsList) {
        const yObs = obs[prop];
        if (yObs === undefined || !isFinite(yObs)) continue;
        const camp = obs.date.startsWith('2025') ? 'jul' : 'may';
        const bArr = calTable[camp] && calTable[camp][site];
        if (!bArr) continue;
        const bObj = { B1: bArr[0], B2: bArr[1], B3: bArr[2], B4: bArr[3], B5: bArr[4], B6: bArr[5], B7: bArr[6] };
        let yPred = model.intercept;
        for (const [c, v] of model.terms) yPred += c * bandOrIndex(v, bObj);
        if (!isFinite(yPred)) continue;
        const pt = { x: yObs, y: yPred, site, camp: obs.campaign };
        if (camp === 'jul') ptsJul.push(pt);
        else ptsMay.push(pt);
        xs.push(yObs);
        ys.push(yPred);
      }
    }

    if (xs.length < 3) {
      el.valBox.hidden = true;
      return;
    }

    el.valBox.hidden = false;
    el.valTitle.textContent = `Validación: ${model.name} (n = ${xs.length})`;

    // Rango de ejes y recta de ajuste lineal (Predicho vs Observado)
    const allVals = [...xs, ...ys];
    const loRaw = Math.min(...allVals);
    const hiRaw = Math.max(...allVals);
    const pad = (hiRaw - loRaw) * 0.08 || 1;
    const axMin = loRaw >= 0 ? Math.max(0, loRaw - pad) : loRaw - pad;
    const axMax = hiRaw + pad;

    const n = xs.length;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      sxx += (xs[i] - mx) ** 2;
      sxy += (xs[i] - mx) * (ys[i] - my);
    }
    const slope = sxx > 1e-12 ? sxy / sxx : 1;
    const inter = my - slope * mx;
    const unitTxt = model.unit && model.unit !== '–' ? ` (${model.unit})` : '';

    if (state.valChart) state.valChart.destroy();
    state.valChart = new Chart(el.valChart.getContext('2d'), {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Línea 1:1',
            type: 'line',
            data: [{ x: axMin, y: axMin }, { x: axMax, y: axMax }],
            borderColor: 'rgba(148,163,184,0.75)',
            borderDash: [5, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
            order: 3,
          },
          {
            label: 'Ajuste lineal',
            type: 'line',
            data: [{ x: axMin, y: inter + slope * axMin }, { x: axMax, y: inter + slope * axMax }],
            borderColor: '#f8fafc',
            borderWidth: 1.6,
            pointRadius: 0,
            fill: false,
            order: 2,
          },
          {
            label: 'Julio 2025',
            data: ptsJul,
            backgroundColor: '#38bdf8',
            borderColor: '#0f172a',
            borderWidth: 1.2,
            pointStyle: 'circle',
            pointRadius: 5,
            pointHoverRadius: 7,
            order: 1,
          },
          {
            label: 'Mayo 2026',
            data: ptsMay,
            backgroundColor: '#ef4444',
            borderColor: '#0f172a',
            borderWidth: 1.2,
            pointStyle: 'rect',
            pointRadius: 5.5,
            pointHoverRadius: 7.5,
            order: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#cbd5e1', boxWidth: 10, font: { size: 10 }, padding: 8, usePointStyle: true },
          },
          tooltip: {
            callbacks: {
              label: ctx => {
                const raw = ctx.raw;
                if (!raw || !raw.site) return ctx.dataset.label;
                return `${raw.site} (${raw.camp}): Obs ${fmt(raw.x, 2)} · Pred ${fmt(raw.y, 2)}`;
              },
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: axMin,
            max: axMax,
            ticks: { color: '#94a3b8', font: { size: 10 }, maxTicksLimit: 5 },
            grid: { color: 'rgba(148,163,184,0.12)' },
            title: { display: true, text: `Observado${unitTxt}`, color: '#cbd5e1', font: { size: 10.5, weight: '600' } },
          },
          y: {
            type: 'linear',
            min: axMin,
            max: axMax,
            ticks: { color: '#94a3b8', font: { size: 10 }, maxTicksLimit: 5 },
            grid: { color: 'rgba(148,163,184,0.12)' },
            title: { display: true, text: `Predicho${unitTxt}`, color: '#cbd5e1', font: { size: 10.5, weight: '600' } },
          },
        },
      },
    });
  }

  const modalState = { sortBy: 'r2', sortDir: -1 };

  function renderModalModelsTable() {
    const wrap = $('tblModels');
    if (!wrap) return;
    const sat = ($('mSat') && $('mSat').value) || state.sat;
    const mode = ($('mMode') && $('mMode').value) || state.modelType;
    const q = (($('mSearch') && $('mSearch').value) || '').trim().toLowerCase();
    const onlyBest = $('mOnlyBest') ? $('mOnlyBest').checked : true;
    const onlyR2 = $('mOnlyR2') ? $('mOnlyR2').checked : false;
    const onlyReport = $('mOnlyReport') ? $('mOnlyReport').checked : false;
    const varsFilter = ($('mVars') && $('mVars').value) || 'all';
    const extraCodes = new Set(['B', 'PSI', 'WSA', 'Pore', 'pH']);

    const mMap = getModelsForSat(sat);
    let items = Object.entries(mMap)
      .filter(([k, m]) => {
        if (m.type !== mode) return false;
        if (onlyBest && !m.best) return false;
        if (onlyR2 && m.r2 < 0.6) return false;
        if (onlyReport && extraCodes.has(modelPropCode(k))) return false;
        if (varsFilter !== 'all' && String(m.nvars) !== varsFilter) return false;
        if (q) {
          const hay = `${m.name} ${m.unit} ${modelEquation(m, false)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map(([k, m]) => ({ key: k, isExtra: extraCodes.has(modelPropCode(k)), ...m }));

    items.sort((a, b) => {
      const sb = modalState.sortBy;
      if (sb === 'name') return a.name.localeCompare(b.name) * modalState.sortDir;
      return ((a[sb] ?? 0) - (b[sb] ?? 0)) * modalState.sortDir;
    });

    if ($('mCount')) $('mCount').textContent = `${items.length} modelo(s)`;

    const arrow = col => (modalState.sortBy === col ? (modalState.sortDir < 0 ? ' ↓' : ' ↑') : '');
    const rows = items.map(m => `
      <tr>
        <td><b>${m.name}</b> <span class="muted">(${m.unit})</span>${m.isExtra ? ' <span class="badge warn" style="font-size:10px;">Extra</span>' : ''}</td>
        <td style="white-space:nowrap;">${m.nvars}${m.best ? ' ★' : ''}</td>
        <td style="font-weight:600;color:${m.r2 >= 0.6 ? '#34d399' : '#fbbf24'};">${fmt(m.r2, 4)}</td>
        <td>${fmt(m.rmse, m.rmse < 1 ? 4 : 2)}</td>
        <td style="font-family:monospace;font-size:11px;">${modelEquation(m, true)}</td>
        <td><button class="ghost-btn small btn-apply-row" data-key="${m.key}" data-sat="${sat}" data-mode="${mode}" data-nvars="${m.nvars}">Ver</button></td>
      </tr>`).join('');

    wrap.innerHTML = rows
      ? `<table><thead><tr>
          <th data-sort="name">Propiedad${arrow('name')}</th>
          <th data-sort="nvars">Vars${arrow('nvars')}</th>
          <th data-sort="r2">R²${arrow('r2')}</th>
          <th data-sort="rmse">RMSE${arrow('rmse')}</th>
          <th>Ecuación lineal</th>
          <th>Mapa</th>
        </tr></thead><tbody>${rows}</tbody></table>`
      : `<div style="padding:16px;text-align:center;" class="muted">Sin modelos que coincidan con los filtros seleccionados.</div>`;

    wrap.querySelectorAll('th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (modalState.sortBy === col) modalState.sortDir *= -1;
        else { modalState.sortBy = col; modalState.sortDir = col === 'name' || col === 'rmse' ? 1 : -1; }
        renderModalModelsTable();
      });
    });

    wrap.querySelectorAll('.btn-apply-row').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.key;
        const targetSat = btn.dataset.sat;
        const targetMode = btn.dataset.mode;
        const targetVars = btn.dataset.nvars;
        el.aboutModal.hidden = true;

        const needFetch = state.sat !== targetSat || state.agg !== (targetMode === 'estacional' ? 'season' : 'single');
        state.sat = targetSat;
        el.segSat.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.sat === targetSat));
        el.landsatPlatforms.hidden = targetSat !== 'landsat';

        state.agg = targetMode === 'estacional' ? 'season' : 'single';
        state.modelType = targetMode;
        el.segAgg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.agg === state.agg));

        state.modelVars = targetVars;
        el.segModelVars.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.nvars === targetVars));

        el.varTabs.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === 'model'));
        populateVars('model');
        if ([...el.selVar.options].some(o => o.value === key)) {
          el.selVar.value = key;
          state.varKey = key;
        }
        syncDefaultCmap();
        updateVarInfo();
        populateTsVars(state.varKey);
        if (needFetch || !state.currentRasters.length) runPipeline(false);
        else renderLayer(false);
      });
    });
  }

  function populateModalTables() {
    if ($('mSat')) $('mSat').value = state.sat;
    if ($('mMode')) $('mMode').value = state.modelType;
    renderModalModelsTable();

    const idxRows = Object.values(INDICES)
      .map(i => `<tr><td><b>${i.name}</b></td><td style="font-family:monospace;font-size:11.5px;">${i.formula}</td><td>${i.desc}</td><td>${i.ref}</td></tr>`)
      .join('');
    $('tblIndices').innerHTML = `<table><thead><tr><th>Índice</th><th>Fórmula</th><th>Descripción</th><th>Fuente</th></tr></thead><tbody>${idxRows}</tbody></table>`;
    renderClusterAndCorr();
  }

  function shortFeatLabel(k) {
    const map = {
      B1: 'B1\nCoastal', B2: 'B2\nBlue', B3: 'B3\nGreen', B4: 'B4\nRed',
      B5: 'B5\nNIR', B6: 'B6\nSWIR1', B7: 'B7\nSWIR2',
      Indice_SI_Nuevo: 'Ind. SI\nNuevo', 'Indice_Fe2+': 'Ind.\nFe2+',
      'Indice_Fe3+': 'Ind.\nFe3+', Indice_Simple: 'Ind.\nSimple', Indice_GVMI: 'Ind.\nGVMI',
    };
    return map[k] || k;
  }

  function singleLineFeatLabel(k) {
    return shortFeatLabel(k).replace('\n', ' ');
  }

  function rdbuColor(r) {
    // Divergente Rojo (-1) -> Blanco (0) -> Azul (+1)
    const v = Math.max(-1, Math.min(1, r));
    if (v >= 0) {
      const t = v;
      const R = Math.round(248 - t * (248 - 10));
      const G = Math.round(250 - t * (250 - 65));
      const B = Math.round(252 - t * (252 - 135));
      return `rgb(${R},${G},${B})`;
    } else {
      const t = -v;
      const R = Math.round(248 - t * (248 - 145));
      const G = Math.round(250 - t * (250 - 20));
      const B = Math.round(252 - t * (252 - 35));
      return `rgb(${R},${G},${B})`;
    }
  }

  function renderClusterAndCorr() {
    if (typeof computeCorrelationAndClusters !== 'function') return;
    const sat = ($('mSat') && $('mSat').value) || state.sat;
    const mode = ($('mMode') && $('mMode').value) || state.modelType;
    const res = computeCorrelationAndClusters(sat, mode, 0.30);
    if (!res) return;
    const { featNames, R, cid, nClusters, n } = res;
    const satLbl = sat === 'sentinel2' ? 'Sentinel-2 L2A' : 'Landsat 9';
    const metaEl = $('clusterMeta');
    if (metaEl) {
      metaEl.textContent = `${satLbl} · Modo ${mode} · n = ${n} observaciones · ${nClusters} clústeres independientes (Complete Linkage, |r| ≥ 0,70).`;
    }

    // ---- 1. Grafo de clústeres (estilo Figura 7) ----
    const cCanvas = $('clusterCanvas');
    if (cCanvas) {
      const ctx = cCanvas.getContext('2d');
      const W = cCanvas.width, H = cCanvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, W, H);

      const clPalette = ['#4b9cd3', '#ebb654', '#52b788', '#e08e45', '#d59bf6', '#d8b497', '#f472b6', '#60a5fa'];
      // Agrupar nodos por clúster
      const groups = Array.from({ length: nClusters }, () => []);
      cid.forEach((c, idx) => groups[c].push(idx));

      // Posicionar centros de clúster en el área útil (dejando margen derecho para leyenda)
      const plotW = W - 185, plotH = H - 30;
      const colsGrid = Math.ceil(Math.sqrt(nClusters * 1.4));
      const rowsGrid = Math.ceil(nClusters / colsGrid);
      const pos = new Array(featNames.length);

      groups.forEach((nodes, gIdx) => {
        const gx = gIdx % colsGrid;
        const gy = Math.floor(gIdx / colsGrid);
        const cx = 60 + ((gx + 0.5) / colsGrid) * (plotW - 80);
        const cy = 25 + ((gy + 0.5) / rowsGrid) * (plotH - 30);
        if (nodes.length === 1) {
          pos[nodes[0]] = { x: cx, y: cy };
        } else {
          const rad = Math.min(82, 26 + nodes.length * 9);
          nodes.forEach((ni, k) => {
            const ang = (2 * Math.PI * k) / nodes.length - Math.PI / 2;
            pos[ni] = { x: cx + rad * Math.cos(ang), y: cy + rad * Math.sin(ang) };
          });
        }
      });

      // Aristas para |r| >= 0.70
      for (let i = 0; i < featNames.length; i++) {
        for (let j = i + 1; j < featNames.length; j++) {
          const ar = Math.abs(R[i][j]);
          if (ar < 0.70) continue;
          ctx.beginPath();
          ctx.moveTo(pos[i].x, pos[i].y);
          ctx.lineTo(pos[j].x, pos[j].y);
          ctx.strokeStyle = cid[i] === cid[j] ? 'rgba(203,213,225,0.55)' : 'rgba(148,163,184,0.28)';
          ctx.lineWidth = 0.8 + ((ar - 0.70) / 0.30) * 3.0;
          ctx.stroke();
        }
      }

      // Nodos
      const nodeR = 24;
      for (let i = 0; i < featNames.length; i++) {
        const { x, y } = pos[i];
        ctx.beginPath();
        ctx.arc(x, y, nodeR, 0, Math.PI * 2);
        ctx.fillStyle = clPalette[cid[i] % clPalette.length];
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        const lines = shortFeatLabel(featNames[i]).split('\n');
        ctx.fillStyle = '#0b1120';
        ctx.font = '700 9.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (lines.length === 1) {
          ctx.fillText(lines[0], x, y);
        } else {
          ctx.fillText(lines[0], x, y - 5.5);
          ctx.fillText(lines[1], x, y + 5.5);
        }
      }

      // Leyenda de clústeres (derecha arriba)
      const lx = W - 165, ly = 18;
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.fillRect(lx, ly, 152, 30 + nClusters * 20);
      ctx.strokeRect(lx, ly, 152, 30 + nClusters * 20);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 11px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Clústeres (Complete)', lx + 10, ly + 16);
      for (let c = 0; c < nClusters; c++) {
        const y = ly + 32 + c * 20;
        ctx.fillStyle = clPalette[c % clPalette.length];
        ctx.fillRect(lx + 10, y - 6, 16, 11);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 11px Inter, sans-serif';
        ctx.fillText(`Clúster ${c + 1} (${groups[c].length})`, lx + 32, y);
      }

      // Leyenda de grosor |r| (derecha abajo)
      const by = H - 86;
      ctx.fillStyle = '#111827';
      ctx.fillRect(lx, by, 152, 72);
      ctx.strokeRect(lx, by, 152, 72);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 10.5px Inter, sans-serif';
      ctx.fillText('Correlación Pearson', lx + 10, by + 16);
      [[0.70, 0.9], [0.85, 2.2], [1.00, 3.8]].forEach(([val, lw], idx) => {
        const y = by + 34 + idx * 15;
        ctx.beginPath();
        ctx.moveTo(lx + 10, y);
        ctx.lineTo(lx + 34, y);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 10.5px Inter, sans-serif';
        ctx.fillText(`|r| = ${val.toFixed(2)}`, lx + 42, y);
      });
    }

    // ---- 2. Matriz triangular de Pearson (estilo Figura 6) ----
    const mCanvas = $('corrCanvas');
    if (mCanvas) {
      const ctx = mCanvas.getContext('2d');
      const W = mCanvas.width, H = mCanvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, W, H);

      const p = featNames.length;
      const padL = 105, padT = 14, padR = 76, padB = 96;
      const cell = Math.floor(Math.min((W - padL - padR) / p, (H - padT - padB) / p));

      for (let i = 0; i < p; i++) {
        // Etiqueta fila (izquierda)
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 9.5px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(singleLineFeatLabel(featNames[i]), padL - 6, padT + i * cell + cell / 2);

        // Etiqueta columna (abajo, rotada -45°)
        ctx.save();
        ctx.translate(padL + i * cell + cell / 2, padT + p * cell + 8);
        ctx.rotate(-Math.PI / 4);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(singleLineFeatLabel(featNames[i]), 0, 0);
        ctx.restore();

        for (let j = 0; j < i; j++) {
          const val = R[i][j];
          const x = padL + j * cell;
          const y = padT + i * cell;
          ctx.fillStyle = rdbuColor(val);
          ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

          ctx.fillStyle = Math.abs(val) > 0.55 ? '#ffffff' : '#0f172a';
          ctx.font = '600 8px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(val.toFixed(2), x + cell / 2, y + cell / 2);
        }
      }

      // Separador entre los 19 índices y las 7 bandas (como en Figura 6)
      const splitIdx = Object.keys(INDICES).length;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(padL, padT + splitIdx * cell);
      ctx.lineTo(padL + splitIdx * cell, padT + splitIdx * cell);
      ctx.lineTo(padL + splitIdx * cell, padT + p * cell);
      ctx.stroke();

      // Barra de color (derecha)
      const cbX = padL + p * cell + 22;
      const cbY = padT + 20;
      const cbH = p * cell - 40;
      const cbW = 14;
      for (let y = 0; y < cbH; y++) {
        const rv = 1 - (2 * y) / (cbH - 1);
        ctx.fillStyle = rdbuColor(rv);
        ctx.fillRect(cbX, cbY + y, cbW, 1.5);
      }
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.strokeRect(cbX, cbY, cbW, cbH);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 9.5px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      [1, 0.5, 0, -0.5, -1].forEach(t => {
        const y = cbY + ((1 - t) / 2) * cbH;
        ctx.fillText(t.toFixed(2), cbX + cbW + 6, y);
      });
    }
  }

  /* ------------------------- Búsqueda STAC ------------------------------- */
  function getSelectedPlatforms() {
    const p = [];
    if (el.chkL9.checked) p.push('landsat-9');
    if (el.chkL8.checked) p.push('landsat-8');
    if (!p.length) {
      el.chkL9.checked = true;
      p.push('landsat-9');
    }
    return p;
  }

  async function searchSTAC(startDate, endDate, maxCloud, bbox) {
    const satCfg = SAT_CONFIG[state.sat];
    const query = { 'eo:cloud_cover': { lte: maxCloud } };
    if (state.sat === 'landsat') {
      query.platform = { in: getSelectedPlatforms() };
    } else {
      query['s2:mgrs_tile'] = { eq: '19KET' };
      query['sat:relative_orbit'] = { eq: 96 };
    }
    const body = {
      collections: [satCfg.collection],
      bbox: bbox || DOMAINS.salar.bbox,
      datetime: `${startDate}T00:00:00Z/${endDate}T23:59:59Z`,
      query,
      limit: 60,
    };
    const res = await fetch(STAC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Error STAC (${res.status})`);
    const data = await res.json();
    if (state.sat === 'sentinel2') {
      return (data.features || []).filter(f => f.assets && f.assets.B04 && f.assets.B11);
    }
    return (data.features || []).filter(f => f.assets && f.assets.red && f.assets.swir16);
  }

  function sceneDateFromId(itemId) {
    if (itemId.startsWith('S2')) {
      return `${itemId.slice(11, 15)}-${itemId.slice(15, 17)}-${itemId.slice(17, 19)}`;
    }
    return itemId.slice(17, 25).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3');
  }

  function renderSceneList(scenes, targetDate) {
    el.sceneList.innerHTML = '';
    if (!scenes.length) {
      el.sceneList.innerHTML = `<div class="hint">Sin escenas encontradas con ese filtro de nubosidad.</div>`;
      return;
    }
    const targetMs = new Date(targetDate + 'T12:00:00Z').getTime();
    const list = scenes.slice(0, 8);
    for (const f of list) {
      const dt = f.properties.datetime.slice(0, 10);
      const cc = f.properties['eo:cloud_cover'];
      const pRaw = (f.properties.platform || '').toLowerCase();
      const plat = pRaw.includes('sentinel-2a') ? 'S2A' : pRaw.includes('sentinel-2b') ? 'S2B' : pRaw.includes('sentinel-2c') ? 'S2C' : pRaw.includes('landsat-9') ? 'L9' : 'L8';
      const div = document.createElement('div');
      const isSelected = state.agg === 'season' || f.id === state.selectedSceneId;
      div.className = 'scene-item' + (isSelected ? ' active' : '');
      const diffDays = Math.round((new Date(dt + 'T12:00:00Z').getTime() - targetMs) / 86400000);
      const diffTxt = diffDays === 0 ? 'exacta' : (diffDays > 0 ? `+${diffDays}d` : `${diffDays}d`);
      div.innerHTML = `
        <span><b>${dt}</b> · ${plat} <span class="muted">(${diffTxt})</span></span>
        <span class="muted">☁ ${fmt(cc, 1)}%</span>
      `;
      div.addEventListener('click', () => {
        if (state.agg === 'single') {
          state.selectedSceneId = f.id;
          renderSceneList(scenes, targetDate);
          runPipeline(true);
        }
      });
      el.sceneList.appendChild(div);
    }
  }

  /* ------------------- Descarga y decodificación GeoTIFF ----------------- */
  function getActiveDomains() {
    const domKey = el.selDomain.value;
    if (domKey === 'cuenca') {
      return [
        { key: 'salar', name: 'Salar del Huasco', bbox: DOMAINS.salar.bbox.slice() },
        { key: 'collacagua', name: 'Collacagua', bbox: DOMAINS.collacagua.bbox.slice() },
      ];
    }
    if (domKey === 'view') {
      const b = map.getBounds();
      return [{
        key: 'view',
        name: 'Vista actual',
        bbox: [
          Number(b.getWest().toFixed(5)),
          Number(b.getSouth().toFixed(5)),
          Number(b.getEast().toFixed(5)),
          Number(b.getNorth().toFixed(5)),
        ],
      }];
    }
    return [{ key: domKey, name: DOMAINS[domKey].name, bbox: DOMAINS[domKey].bbox.slice() }];
  }

  function scaleDN(v, sat, itemId) {
    if (v === 0) return NaN;
    if (sat === 'sentinel2') {
      const dt = sceneDateFromId(itemId);
      return dt >= '2022-01-25' ? (v - 1000) / 10000 : v / 10000;
    }
    return v * SR_SCALE + SR_OFFSET;
  }

  async function fetchSceneGeoTIFF(itemId, bbox, maxSize = 420) {
    const sat = state.sat;
    const satCfg = SAT_CONFIG[sat];
    const [minLon, minLat, maxLon, maxLat] = bbox;
    const assetParams = satCfg.assets.map(a => `assets=${encodeURIComponent(a)}`).join('&');
    const url =
      `${DATA_API}/item/bbox/${minLon},${minLat},${maxLon},${maxLat}.tif` +
      `?collection=${satCfg.collection}&item=${encodeURIComponent(itemId)}` +
      `&${assetParams}&asset_as_band=true&dst_crs=epsg:4326&resampling=nearest&max_size=${maxSize}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Error descargando escena ${itemId} (${res.status})`);
    const buf = await res.arrayBuffer();
    const tiff = await GeoTIFF.fromArrayBuffer(buf);
    const image = await tiff.getImage();
    const rasters = await image.readRasters();
    const width = image.getWidth();
    const height = image.getHeight();
    const n = width * height;

    const bands = {};
    for (let i = 0; i < BAND_KEYS.length; i++) {
      const raw = rasters[i];
      const arr = new Float32Array(n);
      for (let j = 0; j < n; j++) arr[j] = scaleDN(raw[j], sat, itemId);
      bands[BAND_KEYS[i]] = arr;
    }
    bands.QA = rasters[BAND_KEYS.length];
    return { width, height, bbox, bands, itemId, sat };
  }

  function isFill(qaVal, sat = state.sat) {
    if (sat === 'sentinel2') return qaVal === 0;
    return (qaVal & 1) !== 0;
  }

  function isCloudOrFill(qaVal, sat = state.sat) {
    if (sat === 'sentinel2') return qaVal === 0 || qaVal === 3 || qaVal === 8 || qaVal === 9 || qaVal === 10;
    // Bits 0: Fill, 1: Dilated Cloud, 2: Cirrus, 3: Cloud, 4: Cloud Shadow
    return (qaVal & 0b11111) !== 0;
  }

  function compositeRasters(list, applyClouds) {
    const ref = list[0];
    const { width, height, bbox, sat } = ref;
    const n = width * height;
    const bands = {};
    for (const k of BAND_KEYS) bands[k] = new Float32Array(n);
    const qaOut = new Uint16Array(n);
    const counts = new Uint16Array(n);

    for (const r of list) {
      if (r.width !== width || r.height !== height) continue;
      for (let j = 0; j < n; j++) {
        if (isFill(r.bands.QA[j], sat)) continue;
        if (applyClouds && isCloudOrFill(r.bands.QA[j], sat)) continue;
        if (!isFinite(r.bands.B4[j])) continue;
        counts[j]++;
        for (const k of BAND_KEYS) bands[k][j] += r.bands[k][j];
      }
    }
    for (let j = 0; j < n; j++) {
      const c = counts[j];
      if (c === 0) {
        for (const k of BAND_KEYS) bands[k][j] = NaN;
        qaOut[j] = sat === 'sentinel2' ? 0 : 1; // Fill
      } else {
        for (const k of BAND_KEYS) bands[k][j] /= c;
        qaOut[j] = sat === 'sentinel2' ? 5 : 0; // Despejado
      }
    }
    bands.QA = qaOut;
    return {
      width,
      height,
      bbox,
      bands,
      sat,
      scenesUsed: list.map(r => r.itemId),
    };
  }

  /* ----------------------- Evaluación de variables ----------------------- */
  function pixelBandsAt(bands, idx) {
    return {
      B1: bands.B1[idx],
      B2: bands.B2[idx],
      B3: bands.B3[idx],
      B4: bands.B4[idx],
      B5: bands.B5[idx],
      B6: bands.B6[idx],
      B7: bands.B7[idx],
    };
  }

  function computeGrid(raster, varKey) {
    const { width, height, bands, sat } = raster;
    const n = width * height;
    const info = varInfo(varKey, state.sat);
    const maskWater = el.chkWater.checked;
    const maskClouds = el.chkClouds.checked;
    const grid = new Float32Array(n);

    for (let j = 0; j < n; j++) {
      if (isFill(bands.QA[j], sat) || (maskClouds && isCloudOrFill(bands.QA[j], sat))) {
        grid[j] = NaN;
        continue;
      }
      const b = pixelBandsAt(bands, j);
      if (!isFinite(b.B4) || !isFinite(b.B5)) {
        grid[j] = NaN;
        continue;
      }
      if (maskWater) {
        const ndwi = INDICES.NDWI.fn(b);
        if (isFinite(ndwi) && ndwi > 0) {
          grid[j] = NaN;
          continue;
        }
      }
      let val = NaN;
      if (info.kind === 'band') {
        val = b[varKey];
      } else if (info.kind === 'index') {
        val = info.fn(b);
      } else if (info.kind === 'model') {
        val = evalModel(info, v => bandOrIndex(v, b));
      }
      grid[j] = isFinite(val) ? val : NaN;
    }
    return grid;
  }

  function computeStatsMulti(grids) {
    const valid = [];
    for (const grid of grids) {
      for (let i = 0; i < grid.length; i++) {
        if (isFinite(grid[i])) valid.push(grid[i]);
      }
    }
    if (!valid.length) return null;
    valid.sort((a, b) => a - b);
    const m = valid.length;
    const pct = p => valid[Math.min(m - 1, Math.max(0, Math.floor((p / 100) * (m - 1))))];
    let sum = 0;
    for (let i = 0; i < m; i++) sum += valid[i];
    return {
      count: m,
      min: valid[0],
      p2: pct(2),
      median: pct(50),
      mean: sum / m,
      p98: pct(98),
      max: valid[m - 1],
      sorted: valid,
    };
  }

  /* ------------------------- Renderizado en Canvas ----------------------- */
  function renderLayer(shouldFit = false) {
    const rasters = state.currentRasters;
    if (!rasters || !rasters.length) return;
    const info = varInfo(state.varKey, state.sat);
    const maskClouds = el.chkClouds.checked;
    const canvases = [];

    if (info.kind === 'rgb') {
      state.currentGrids = [];
      const [rK, gK, bK] = info.bands;
      const chStats = [rK, gK, bK].map(k => {
        const vals = [];
        for (const raster of rasters) {
          const arr = raster.bands[k];
          for (let i = 0; i < arr.length; i++) {
            if (isFill(raster.bands.QA[i]) || (maskClouds && isCloudOrFill(raster.bands.QA[i]))) continue;
            if (isFinite(arr[i])) vals.push(arr[i]);
          }
        }
        vals.sort((a, b) => a - b);
        const lo = vals[Math.floor(vals.length * 0.02)] ?? 0;
        const hi = vals[Math.floor(vals.length * 0.98)] ?? 0.5;
        return [lo, hi > lo ? hi : lo + 0.01];
      });

      for (const raster of rasters) {
        const { width, height, bands } = raster;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(width, height);
        const data = imgData.data;
        const rArr = bands[rK], gArr = bands[gK], bArr = bands[bK];
        for (let i = 0; i < width * height; i++) {
          const p = i * 4;
          if (isFill(bands.QA[i]) || (maskClouds && isCloudOrFill(bands.QA[i])) || !isFinite(rArr[i])) {
            data[p + 3] = 0;
            continue;
          }
          const rn = Math.max(0, Math.min(1, (rArr[i] - chStats[0][0]) / (chStats[0][1] - chStats[0][0])));
          const gn = Math.max(0, Math.min(1, (gArr[i] - chStats[1][0]) / (chStats[1][1] - chStats[1][0])));
          const bn = Math.max(0, Math.min(1, (bArr[i] - chStats[2][0]) / (chStats[2][1] - chStats[2][0])));
          data[p] = Math.round(Math.pow(rn, 0.85) * 255);
          data[p + 1] = Math.round(Math.pow(gn, 0.85) * 255);
          data[p + 2] = Math.round(Math.pow(bn, 0.85) * 255);
          data[p + 3] = 255;
        }
        ctx.putImageData(imgData, 0, 0);
        canvases.push(canvas);
      }
      el.statsCard.hidden = true;
      updateLegend(null);
    } else {
      const grids = rasters.map(r => computeGrid(r, state.varKey));
      state.currentGrids = grids;
      const stats = computeStatsMulti(grids);
      if (!stats) {
        setStatus('Todos los píxeles quedaron enmascarados (nubes o agua). Pruebe desactivar una máscara o cambiar la fecha.', 'error');
        return;
      }

      let vmin = stats.p2;
      let vmax = stats.p98;
      if (el.selStretch.value === 'minmax') {
        vmin = stats.min;
        vmax = stats.max;
      } else if (el.selStretch.value === 'manual') {
        const mMin = parseFloat(el.inpMin.value);
        const mMax = parseFloat(el.inpMax.value);
        if (isFinite(mMin)) vmin = mMin;
        if (isFinite(mMax)) vmax = mMax;
      } else {
        el.inpMin.value = Number(vmin.toFixed(3));
        el.inpMax.value = Number(vmax.toFixed(3));
      }
      if (vmax <= vmin) vmax = vmin + 1e-6;
      state.currentMin = vmin;
      state.currentMax = vmax;

      const cmap = el.selCmap.value;
      const rev = el.chkReverse.checked;
      const lut = buildLUT(cmap, rev);
      const span = vmax - vmin;

      for (let ri = 0; ri < rasters.length; ri++) {
        const { width, height } = rasters[ri];
        const grid = grids[ri];
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(width, height);
        const data = imgData.data;

        for (let i = 0; i < grid.length; i++) {
          const v = grid[i];
          const p = i * 4;
          if (!isFinite(v)) {
            data[p + 3] = 0;
            continue;
          }
          const t = Math.max(0, Math.min(1, (v - vmin) / span));
          const idx = Math.round(t * 255) * 3;
          data[p] = lut[idx];
          data[p + 1] = lut[idx + 1];
          data[p + 2] = lut[idx + 2];
          data[p + 3] = 255;
        }
        ctx.putImageData(imgData, 0, 0);
        canvases.push(canvas);
      }

      updateStatsUI(stats, info);
      drawHistogram(stats, vmin, vmax, cmap, rev);
      updateLegend({ info, vmin, vmax, cmap, rev, raster: rasters[0] });
    }

    state.currentCanvases = canvases;
    const opacity = Number(el.rngOpacity.value) / 100;

    for (const ov of state.overlays) map.removeLayer(ov);
    state.overlays = [];

    const unionBounds = L.latLngBounds([]);
    for (let ri = 0; ri < rasters.length; ri++) {
      const bbox = rasters[ri].bbox;
      const bounds = L.latLngBounds([[bbox[1], bbox[0]], [bbox[3], bbox[2]]]);
      const ov = L.imageOverlay(canvases[ri].toDataURL('image/png'), bounds, { opacity, interactive: false }).addTo(map);
      state.overlays.push(ov);
      unionBounds.extend(bounds);
    }

    if (shouldFit && el.selDomain.value !== 'view' && unionBounds.isValid()) {
      map.fitBounds(unionBounds, { padding: [20, 20] });
    }
    const r0 = rasters[0];
    const satTag = r0.sat === 'sentinel2' ? 'S2' : 'L9/8';
    const scMsg = r0.scenesUsed.length > 1
      ? `${satTag} · ${r0.scenesUsed.length} escenas (promedio trimestral)`
      : `${satTag} · escena ${sceneDateFromId(r0.scenesUsed[0])}`;
    setStatus(`Listo: ${info.name} · ${scMsg}. Haz clic en el mapa para inspeccionar un píxel.`, 'ok');
  }

  function updateLegend(cfg) {
    if (!legendDiv) return;
    if (!cfg) {
      legendDiv.style.display = 'none';
      return;
    }
    const { info, vmin, vmax, cmap, rev, raster } = cfg;
    const unit = info.unit && info.unit !== '–' ? ` (${info.unit})` : '';
    const mid = (vmin + vmax) / 2;
    const dec = Math.abs(vmax - vmin) < 2 ? 3 : (Math.abs(vmax - vmin) < 20 ? 2 : 1);
    const satTag = raster.sat === 'sentinel2' ? 'Sentinel-2' : 'Landsat';
    const scLabel = raster.scenesUsed.length > 1
      ? `${satTag} · Promedio (${raster.scenesUsed.length} escenas)`
      : `${satTag} · Escena ${sceneDateFromId(raster.scenesUsed[0])}`;
    legendDiv.style.display = 'block';
    legendDiv.innerHTML = `
      <div class="legend-title">${info.name}${unit}</div>
      <div class="legend-bar" style="background:${cssGradient(cmap, rev)};"></div>
      <div class="legend-ticks">
        <span>${fmt(vmin, dec)}</span>
        <span>${fmt(mid, dec)}</span>
        <span>${fmt(vmax, dec)}</span>
      </div>
      <div class="legend-sub">${scLabel}</div>
    `;
  }

  function updateStatsUI(stats, info) {
    const dec = Math.abs(stats.p98 - stats.p2) < 2 ? 3 : 2;
    el.statsCard.hidden = false;
    el.statsBox.innerHTML = `
      <div class="stat"><span class="k">Mín</span><span class="v">${fmt(stats.min, dec)}</span></div>
      <div class="stat"><span class="k">P2</span><span class="v">${fmt(stats.p2, dec)}</span></div>
      <div class="stat"><span class="k">Media</span><span class="v">${fmt(stats.mean, dec)}</span></div>
      <div class="stat"><span class="k">Mediana</span><span class="v">${fmt(stats.median, dec)}</span></div>
      <div class="stat"><span class="k">P98</span><span class="v">${fmt(stats.p98, dec)}</span></div>
      <div class="stat"><span class="k">Máx</span><span class="v">${fmt(stats.max, dec)}</span></div>
    `;
  }

  function drawHistogram(stats, vmin, vmax, cmap, rev) {
    const c = el.histCanvas;
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    const bins = 36;
    const counts = new Uint32Array(bins);
    const span = vmax - vmin;
    for (const v of stats.sorted) {
      if (v < vmin || v > vmax) continue;
      const bi = Math.min(bins - 1, Math.floor(((v - vmin) / span) * bins));
      counts[bi]++;
    }
    let maxC = 1;
    for (let i = 0; i < bins; i++) if (counts[i] > maxC) maxC = counts[i];
    const lut = buildLUT(cmap, rev);
    const bw = W / bins;
    for (let i = 0; i < bins; i++) {
      const h = (counts[i] / maxC) * (H - 10);
      const li = Math.round((i / (bins - 1)) * 255) * 3;
      ctx.fillStyle = `rgb(${lut[li]},${lut[li + 1]},${lut[li + 2]})`;
      ctx.fillRect(i * bw + 0.5, H - h - 2, Math.max(1, bw - 1), h);
    }
  }

  /* ----------------------- Flujo principal ------------------------------- */
  async function loadDomainRaster(dom, scenesToUse) {
    const cacheKey = `${state.sat}|${state.agg}|${scenesToUse.join(',')}|${dom.bbox.join(',')}`;
    let raster = state.rasterCache.get(cacheKey);
    if (!raster) {
      const maxSz = state.sat === 'sentinel2'
        ? (dom.key === 'collacagua' ? 420 : 560)
        : (dom.key === 'collacagua' ? 320 : 420);
      if (scenesToUse.length === 1) {
        const r = await fetchSceneGeoTIFF(scenesToUse[0], dom.bbox, maxSz);
        raster = { ...r, domainName: dom.name, scenesUsed: [r.itemId] };
      } else {
        const parts = [];
        for (let i = 0; i < scenesToUse.length; i++) {
          showLoader(true, `${dom.name}: escena ${i + 1}/${scenesToUse.length}…`);
          parts.push(await fetchSceneGeoTIFF(scenesToUse[i], dom.bbox, Math.min(360, maxSz)));
        }
        raster = { ...compositeRasters(parts, el.chkClouds.checked), domainName: dom.name };
      }
      state.rasterCache.set(cacheKey, raster);
    }
    return raster;
  }

  async function runPipeline(skipSearch = false) {
    const date = el.inpDate.value || '2025-07-17';
    const maxCloud = Number(el.rngCloud.value);
    const domains = getActiveDomains();
    const searchBbox = DOMAINS.salar.bbox;

    try {
      showLoader(true, 'Buscando escenas Landsat…');
      setStatus('Consultando catálogo Landsat Colección 2 Nivel 2…');

      let scenesToUse = [];
      if (state.agg === 'single') {
        if (!skipSearch || !state.scenes.length) {
          const s0 = addDays(date, -45);
          const s1 = addDays(date, 45);
          const found = await searchSTAC(s0, s1, maxCloud, searchBbox);
          const tMs = new Date(date + 'T12:00:00Z').getTime();
          found.sort((a, b) =>
            Math.abs(new Date(a.properties.datetime).getTime() - tMs) -
            Math.abs(new Date(b.properties.datetime).getTime() - tMs)
          );
          state.scenes = found;
          state.selectedSceneId = found[0] ? found[0].id : null;
        }
        renderSceneList(state.scenes, date);
        if (!state.selectedSceneId) {
          showLoader(false);
          setStatus('No se encontraron escenas despejadas en ±45 días. Aumente la nubosidad máxima o pruebe otra fecha.', 'error');
          return;
        }
        scenesToUse = [state.selectedSceneId];
      } else {
        const [s0, s1] = seasonRange(date);
        const found = await searchSTAC(s0, s1, maxCloud, searchBbox);
        found.sort((a, b) => a.properties.datetime.localeCompare(b.properties.datetime));
        state.scenes = found;
        renderSceneList(found, date);
        if (!found.length) {
          showLoader(false);
          setStatus(`No se encontraron escenas entre ${s0} y ${s1}. Aumente la nubosidad máxima.`, 'error');
          return;
        }
        scenesToUse = found
          .slice()
          .sort((a, b) => (a.properties['eo:cloud_cover'] ?? 100) - (b.properties['eo:cloud_cover'] ?? 100))
          .slice(0, 6)
          .map(f => f.id);
      }

      showLoader(true, domains.length > 1 ? 'Descargando Salar del Huasco y Collacagua…' : `Descargando ${domains[0].name}…`);
      const rasters = await Promise.all(domains.map(d => loadDomainRaster(d, scenesToUse)));

      state.currentRasters = rasters;
      renderLayer(true);

      if (window.innerWidth <= 820) {
        el.sidebar.classList.add('collapsed');
      }
    } catch (err) {
      console.error(err);
      setStatus(`Error: ${err.message}`, 'error');
    } finally {
      showLoader(false);
    }
  }

  /* ---------------------- Inspección de píxel ---------------------------- */
  function sampleRasterAt(raster, lat, lon) {
    const [minLon, minLat, maxLon, maxLat] = raster.bbox;
    if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) return null;
    const col = Math.min(raster.width - 1, Math.max(0, Math.floor(((lon - minLon) / (maxLon - minLon)) * raster.width)));
    const row = Math.min(raster.height - 1, Math.max(0, Math.floor(((maxLat - lat) / (maxLat - minLat)) * raster.height)));
    const idx = row * raster.width + col;
    return { idx, bands: pixelBandsAt(raster.bands, idx), qa: raster.bands.QA[idx] };
  }

  function sampleAnyRasterAt(lat, lon) {
    for (const r of state.currentRasters) {
      const s = sampleRasterAt(r, lat, lon);
      if (s) return s;
    }
    return null;
  }

  function inspectPoint(lat, lon, label = null) {
    state.clickedLatLng = { lat, lon, label: label || `${lat.toFixed(4)}, ${lon.toFixed(4)}` };
    clickMarkerLayer.clearLayers();
    const cm = L.circleMarker([lat, lon], {
      radius: 6, color: '#fff', weight: 2, fillColor: '#38bdf8', fillOpacity: 0.9,
    }).addTo(clickMarkerLayer);

    if (!state.currentRasters.length) {
      cm.bindPopup(`<b>${state.clickedLatLng.label}</b><br><span class="muted">Genera un mapa para ver los valores.</span>`).openPopup();
      return;
    }

    const s = sampleAnyRasterAt(lat, lon);
    if (!s || !isFinite(s.bands.B4)) {
      cm.bindPopup(`<b>${state.clickedLatLng.label}</b><br>Fuera del dominio o sin datos.`).openPopup();
      return;
    }

    const b = s.bands;
    const ndwi = INDICES.NDWI.fn(b);
    const isWater = isFinite(ndwi) && ndwi > 0;
    const info = varInfo(state.varKey, state.sat);
    let activeVal = '–';
    if (info.kind === 'model') activeVal = fmt(evalModel(info, v => bandOrIndex(v, b)), 2) + (info.unit !== '–' ? ' ' + info.unit : '');
    else if (info.kind === 'index') activeVal = fmt(info.fn(b), 4);
    else if (info.kind === 'band') activeVal = fmt(b[state.varKey], 4);
    else activeVal = `R:${fmt(b.B4, 3)} G:${fmt(b.B3, 3)} B:${fmt(b.B2, 3)}`;

    let obsHtml = '';
    if (info.kind === 'model' && label && OBSERVED_DATA[label]) {
      const prop = modelPropCode(state.varKey);
      const items = OBSERVED_DATA[label]
        .filter(o => o[prop] !== undefined)
        .map(o => `${o.campaign}: <b>${fmt(o[prop], 2)}</b>`)
        .join(' · ');
      if (items) {
        obsHtml = `<div style="margin:3px 0;font-size:11.5px;color:#fbbf24;">◆ Real (in situ): ${items}</div>`;
      }
    }

    cm.bindPopup(`
      <div style="min-width:175px;">
        <b>${state.clickedLatLng.label}</b><br>
        <div style="margin:4px 0;font-size:13px;color:#38bdf8;"><b>${info.name}:</b> ${activeVal}</div>
        ${obsHtml}
        ${isWater ? '<div style="color:#fbbf24;font-size:11px;">⚠ Píxel clasificado como agua (NDWI &gt; 0)</div>' : ''}
        <div style="font-size:11px;color:#94a3b8;margin-top:3px;">Lat ${lat.toFixed(5)}°, Lon ${lon.toFixed(5)}°</div>
      </div>
    `).openPopup();

    // Llenar tabla completa en el panel
    el.pixelCard.hidden = false;
    el.pixelCoords.textContent = label ? `(${label})` : `(${lat.toFixed(4)}°, ${lon.toFixed(4)}°)`;

    let html = '<table><tbody>';
    html += '<tr class="sec-row"><td colspan="2">Predicciones estacionales (mejor 3/4 var)</td></tr>';
    for (const m of Object.values(MODELS).filter(x => x.type === 'estacional' && x.best)) {
      const val = evalModel(m, v => bandOrIndex(v, b));
      html += `<tr><td>${m.name} (${m.unit})</td><td>${fmt(val, m.rmse < 1 ? 3 : 2)}</td></tr>`;
    }
    html += '<tr class="sec-row"><td colspan="2">Predicciones escena puntual VIF (mejor 3/4 var)</td></tr>';
    for (const m of Object.values(MODELS).filter(x => x.type === 'puntual' && x.best)) {
      const val = evalModel(m, v => bandOrIndex(v, b));
      html += `<tr><td>${m.name} (${m.unit})</td><td>${fmt(val, m.rmse < 1 ? 3 : 2)}</td></tr>`;
    }
    html += '<tr class="sec-row"><td colspan="2">Índices espectrales (Tabla 3)</td></tr>';
    for (const idx of Object.values(INDICES)) {
      html += `<tr><td>${idx.name}</td><td>${fmt(idx.fn(b), 4)}</td></tr>`;
    }
    html += '<tr class="sec-row"><td colspan="2">Bandas Landsat 9 (reflectancia)</td></tr>';
    for (const [k, bInfo] of Object.entries(BANDS)) {
      html += `<tr><td>${bInfo.name}</td><td>${fmt(b[k], 4)}</td></tr>`;
    }
    html += '</tbody></table>';
    el.pixelTable.innerHTML = html;
  }

  map.on('click', e => {
    inspectPoint(e.latlng.lat, e.latlng.lng);
  });

  /* ------------------------- Serie temporal ------------------------------ */
  async function fetchPointValues(itemId, lat, lon) {
    const sat = state.sat;
    const satCfg = SAT_CONFIG[sat];
    const assetParams = satCfg.assets.map(a => `assets=${encodeURIComponent(a)}`).join('&');
    const url = `${DATA_API}/item/point/${lon},${lat}?collection=${satCfg.collection}&item=${encodeURIComponent(itemId)}&${assetParams}&asset_as_band=true`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = await res.json();
    const vals = j.values || [];
    if (vals.length < 8 || vals[3] === 0) return null;
    if (isFill(vals[7], sat) || (el.chkClouds.checked && isCloudOrFill(vals[7], sat))) return null;
    const b = {};
    for (let i = 0; i < BAND_KEYS.length; i++) b[BAND_KEYS[i]] = scaleDN(vals[i], sat, itemId);
    return b;
  }

  function populateTsVars(selectedKey = null) {
    if (!el.tsVar) return;
    el.tsVar.innerHTML = '';
    const mMap = getModelsForSat(state.sat);
    const extraCodes = new Set(['B', 'PSI', 'WSA', 'Pore', 'pH']);

    const gRepMain = document.createElement('optgroup');
    gRepMain.label = `★ Del informe · R² ≥ 0,60 (${state.modelType})`;
    const gRepExp = document.createElement('optgroup');
    gRepExp.label = `Del informe · R² < 0,60 (${state.modelType})`;
    const gExtra = document.createElement('optgroup');
    gExtra.label = `+ Adicionales (fuera del informe)`;
    for (const [k, m] of Object.entries(mMap)) {
      if (m.type !== state.modelType || !m.best) continue;
      const isExtra = extraCodes.has(modelPropCode(k));
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = `${isExtra ? '[Extra] ' : ''}${m.name} (${m.unit}) · R² ${m.r2.toFixed(2).replace('.', ',')}`;
      if (isExtra) gExtra.appendChild(opt);
      else if (m.r2 >= 0.6) gRepMain.appendChild(opt);
      else gRepExp.appendChild(opt);
    }
    if (gRepMain.children.length) el.tsVar.appendChild(gRepMain);
    if (gRepExp.children.length) el.tsVar.appendChild(gRepExp);
    if (gExtra.children.length) el.tsVar.appendChild(gExtra);

    const gIdx = document.createElement('optgroup');
    gIdx.label = 'Índices espectrales';
    for (const [k, idx] of Object.entries(INDICES)) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = idx.name;
      gIdx.appendChild(opt);
    }
    el.tsVar.appendChild(gIdx);

    const gBand = document.createElement('optgroup');
    gBand.label = 'Bandas Landsat 9';
    for (const [k, b] of Object.entries(BANDS)) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = b.name;
      gBand.appendChild(opt);
    }
    el.tsVar.appendChild(gBand);

    const target = selectedKey || state.varKey;
    if (target && [...el.tsVar.options].some(o => o.value === target)) {
      el.tsVar.value = target;
    } else if (target && MODELS[target]) {
      const prop = modelPropCode(target);
      const match = [...el.tsVar.options].find(o => MODELS[o.value] && modelPropCode(o.value) === prop);
      if (match) el.tsVar.value = match.value;
    }
  }

  async function runTimeSeries() {
    const tsKey = (el.tsVar && el.tsVar.value) || state.varKey;
    const info = varInfo(tsKey, state.sat);
    if (!info || info.kind === 'rgb') {
      setStatus('Selecciona un modelo, índice o banda para graficar la serie temporal.', 'error');
      return;
    }
    const from = el.tsFrom.value || '2025-01-01';
    const to = el.tsTo.value || todayISO();
    const maxCloud = Number(el.rngCloud.value);
    const mode = el.tsWhere.value;
    let points = [];
    if (mode === 'cal') {
      points = SAMPLE_POINTS.filter(p => p.type === 'cal');
    } else if (mode.startsWith('site:')) {
      const sName = mode.slice(5);
      const found = SAMPLE_POINTS.find(p => p.name === sName);
      points = found ? [found] : [{ name: state.clickedLatLng.label, lat: state.clickedLatLng.lat, lon: state.clickedLatLng.lon }];
    } else {
      points = [{ name: state.clickedLatLng.label, lat: state.clickedLatLng.lat, lon: state.clickedLatLng.lon }];
    }

    el.tsTitle.textContent = `Serie temporal · ${info.name}`;
    el.btnTsRun.disabled = true;

    try {
      const cacheKey = `${state.sat}|${from}|${to}|${maxCloud}|${el.chkClouds.checked}|${points.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(';')}`;
      let cached = state.tsBandCache.get(cacheKey);

      if (!cached) {
        el.tsSub.textContent = 'Buscando escenas…';
        const scenes = await searchSTAC(from, to, maxCloud, DOMAINS.cuenca.bbox);
        scenes.sort((a, b) => a.properties.datetime.localeCompare(b.properties.datetime));
        if (!scenes.length) {
          el.tsSub.textContent = 'Sin escenas en el rango seleccionado.';
          return;
        }
        const step = Math.max(1, Math.ceil(scenes.length / 35));
        const sampled = scenes.filter((_, i) => i % step === 0);
        const labels = sampled.map(f => f.properties.datetime.slice(0, 10));
        const bandsMatrix = [];

        for (let i = 0; i < sampled.length; i++) {
          el.tsSub.textContent = `Consultando escena ${i + 1}/${sampled.length} (${labels[i]})…`;
          const results = await Promise.all(points.map(p => fetchPointValues(sampled[i].id, p.lat, p.lon)));
          bandsMatrix.push(results);
        }
        cached = { labels, bandsMatrix };
        state.tsBandCache.set(cacheKey, cached);
      }

      const { labels, bandsMatrix } = cached;
      const palette = ['#38bdf8', '#fb7185', '#34d399', '#a78bfa', '#f97316', '#2dd4bf', '#e879f9', '#60a5fa'];
      const datasets = points.map((p, idx) => ({
        label: `${p.name} (modelo)`,
        data: [],
        borderColor: palette[idx % palette.length],
        backgroundColor: palette[idx % palette.length],
        tension: 0.2,
        pointRadius: 3,
      }));
      const csvRows = [];

      for (let i = 0; i < labels.length; i++) {
        bandsMatrix[i].forEach((b, pi) => {
          let val = null;
          if (b) {
            if (info.kind === 'model') val = evalModel(info, v => bandOrIndex(v, b));
            else if (info.kind === 'index') val = info.fn(b);
            else if (info.kind === 'band') val = b[tsKey];
            if (!isFinite(val)) val = null;
          }
          datasets[pi].data.push(val);
          csvRows.push({ fecha: labels[i], punto: points[pi].name, variable: info.name, valor: val ?? '', real: '' });
        });
      }

      // Superponer valores reales medidos en laboratorio (OBSERVED_DATA)
      let obsCount = 0;
      if (info.kind === 'model') {
        const prop = modelPropCode(tsKey);
        const labelMs = labels.map(d => new Date(d + 'T12:00:00Z').getTime());

        points.forEach((pt, pi) => {
          const obsList = OBSERVED_DATA[pt.name];
          if (!obsList) return;
          const obsData = new Array(labels.length).fill(null);
          let hasAny = false;
          for (const obs of obsList) {
            const v = obs[prop];
            if (v === undefined || obs.date < from || obs.date > to) continue;
            const tMs = new Date(obs.date + 'T12:00:00Z').getTime();
            let bestIdx = -1, bestDiff = Infinity;
            for (let k = 0; k < labelMs.length; k++) {
              const diff = Math.abs(labelMs[k] - tMs);
              if (diff < bestDiff) { bestDiff = diff; bestIdx = k; }
            }
            if (bestIdx >= 0 && bestDiff <= 25 * 86400000) {
              obsData[bestIdx] = v;
              hasAny = true;
              obsCount++;
              csvRows.push({ fecha: obs.date, punto: pt.name, variable: info.name, valor: '', real: v });
            }
          }
          if (hasAny) {
            datasets.push({
              label: points.length === 1 ? `◆ Valor real in situ (${pt.name})` : `◆ Real: ${pt.name}`,
              data: obsData,
              showLine: false,
              pointStyle: 'rectRot',
              pointRadius: 8,
              pointHoverRadius: 10,
              backgroundColor: '#fbbf24',
              borderColor: points.length === 1 ? '#0f172a' : palette[pi % palette.length],
              borderWidth: 2,
              order: -1,
            });
          }
        });
      }

      state.tsData = csvRows;
      const obsNote = obsCount > 0 ? ` · ◆ ${obsCount} valor(es) real(es) in situ` : '';
      el.tsSub.textContent = `${labels.length} fechas (${from} a ${to})${obsNote}`;

      if (state.tsChart) state.tsChart.destroy();
      state.tsChart = new Chart(el.tsChart.getContext('2d'), {
        type: 'line',
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          spanGaps: true,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { labels: { color: '#cbd5e1', boxWidth: 12, font: { size: 11 } } },
          },
          scales: {
            x: { ticks: { color: '#94a3b8', maxTicksLimit: 10 }, grid: { color: 'rgba(148,163,184,0.12)' } },
            y: {
              ticks: { color: '#94a3b8' },
              grid: { color: 'rgba(148,163,184,0.12)' },
              title: { display: Boolean(info.unit && info.unit !== '–'), text: info.unit, color: '#cbd5e1' },
            },
          },
        },
      });
    } catch (err) {
      el.tsSub.textContent = `Error: ${err.message}`;
    } finally {
      el.btnTsRun.disabled = false;
    }
  }

  /* --------------------------- Exportaciones ----------------------------- */
  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function exportPNG() {
    if (!state.currentCanvases.length) return;
    if (state.currentCanvases.length === 1) {
      state.currentCanvases[0].toBlob(blob => {
        downloadBlob(blob, `salar_huasco_${state.varKey}_${el.inpDate.value}.png`);
      });
      return;
    }
    // Componer ambos dominios lado a lado en un solo PNG
    const [c1, c2] = state.currentCanvases;
    const pad = 20;
    const out = document.createElement('canvas');
    out.width = c1.width + c2.width + pad * 3;
    out.height = Math.max(c1.height, c2.height) + pad * 2;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c1, pad, pad);
    ctx.drawImage(c2, c1.width + pad * 2, pad);
    out.toBlob(blob => {
      downloadBlob(blob, `salar_collacagua_${state.varKey}_${el.inpDate.value}.png`);
    });
  }

  // Escritor mínimo de GeoTIFF Float32 EPSG:4326
  function exportGeoTIFF() {
    const r = state.currentRasters[0];
    const grid = state.currentGrids[0];
    if (!r || !grid) {
      setStatus('GeoTIFF disponible para modelos, índices y bandas (no RGB).', 'error');
      return;
    }
    const { width, height, bbox } = r;
    const [minLon, minLat, maxLon, maxLat] = bbox;
    const scaleX = (maxLon - minLon) / width;
    const scaleY = (maxLat - minLat) / height;

    const pixelBytes = width * height * 4;
    const numTags = 13;
    const ifdOffset = 8;
    const ifdSize = 2 + numTags * 12 + 4;
    const extraOffset = ifdOffset + ifdSize;
    // Extra data: 3 doubles (scale) + 6 doubles (tiepoint) + 8 shorts (GeoKeyDirectory)
    const scaleOff = extraOffset;
    const tieOff = scaleOff + 24;
    const geoOff = tieOff + 48;
    const dataOffset = geoOff + 16;

    const buf = new ArrayBuffer(dataOffset + pixelBytes);
    const dv = new DataView(buf);
    // Header II 42
    dv.setUint8(0, 0x49); dv.setUint8(1, 0x49);
    dv.setUint16(2, 42, true);
    dv.setUint32(4, ifdOffset, true);

    let p = ifdOffset;
    dv.setUint16(p, numTags, true); p += 2;
    const writeTag = (tag, type, count, val) => {
      dv.setUint16(p, tag, true);
      dv.setUint16(p + 2, type, true);
      dv.setUint32(p + 4, count, true);
      if (type === 3 && count === 1) dv.setUint16(p + 8, val, true);
      else dv.setUint32(p + 8, val, true);
      p += 12;
    };

    writeTag(256, 4, 1, width);          // ImageWidth
    writeTag(257, 4, 1, height);         // ImageLength
    writeTag(258, 3, 1, 32);             // BitsPerSample
    writeTag(259, 3, 1, 1);              // Compression = None
    writeTag(262, 3, 1, 1);              // Photometric = BlackIsZero
    writeTag(273, 4, 1, dataOffset);     // StripOffsets
    writeTag(277, 3, 1, 1);              // SamplesPerPixel
    writeTag(278, 4, 1, height);         // RowsPerStrip
    writeTag(279, 4, 1, pixelBytes);     // StripByteCounts
    writeTag(339, 3, 1, 3);              // SampleFormat = IEEE Float
    writeTag(33550, 12, 3, scaleOff);    // ModelPixelScaleTag
    writeTag(33922, 12, 6, tieOff);      // ModelTiepointTag
    writeTag(34735, 3, 8, geoOff);       // GeoKeyDirectoryTag
    dv.setUint32(p, 0, true);            // Next IFD

    // ModelPixelScale
    dv.setFloat64(scaleOff, scaleX, true);
    dv.setFloat64(scaleOff + 8, scaleY, true);
    dv.setFloat64(scaleOff + 16, 0, true);
    // ModelTiepoint (0,0,0 -> minLon, maxLat, 0)
    dv.setFloat64(tieOff, 0, true);
    dv.setFloat64(tieOff + 8, 0, true);
    dv.setFloat64(tieOff + 16, 0, true);
    dv.setFloat64(tieOff + 24, minLon, true);
    dv.setFloat64(tieOff + 32, maxLat, true);
    dv.setFloat64(tieOff + 40, 0, true);
    // GeoKeyDirectory (WGS84 = 4326)
    const geoKeys = [1, 1, 0, 1, 2048, 0, 1, 4326];
    geoKeys.forEach((v, i) => dv.setUint16(geoOff + i * 2, v, true));

    // Pixel data
    const out = new Float32Array(buf, dataOffset, width * height);
    for (let i = 0; i < grid.length; i++) out[i] = isFinite(grid[i]) ? grid[i] : -9999;

    downloadBlob(new Blob([buf], { type: 'image/tiff' }), `salar_huasco_${state.varKey}_${el.inpDate.value}.tif`);
  }

  function exportPointsCSV() {
    if (!state.currentRasters.length) return;
    const modelKeys = Object.keys(MODELS);
    const idxKeys = Object.keys(INDICES);
    const headers = ['punto', 'tipo', 'lat', 'lon', ...modelKeys, ...idxKeys, ...BAND_KEYS];
    const lines = [headers.join(',')];

    for (const pt of SAMPLE_POINTS) {
      const s = sampleAnyRasterAt(pt.lat, pt.lon);
      if (!s || !isFinite(s.bands.B4)) continue;
      const b = s.bands;
      const row = [
        `"${pt.name}"`, pt.type, pt.lat, pt.lon,
        ...modelKeys.map(k => {
          const v = evalModel(MODELS[k], x => bandOrIndex(x, b));
          return isFinite(v) ? v.toFixed(4) : '';
        }),
        ...idxKeys.map(k => {
          const v = INDICES[k].fn(b);
          return isFinite(v) ? v.toFixed(5) : '';
        }),
        ...BAND_KEYS.map(k => (isFinite(b[k]) ? b[k].toFixed(5) : '')),
      ];
      lines.push(row.join(','));
    }
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `puntos_salar_huasco_${el.inpDate.value}.csv`);
  }

  function exportTsCSV() {
    if (!state.tsData || !state.tsData.length) return;
    const lines = ['fecha,punto,variable,valor_predicho,valor_real_in_situ'];
    for (const r of state.tsData) {
      lines.push(`${r.fecha},"${r.punto}","${r.variable}",${r.valor},${r.real ?? ''}`);
    }
    const k = (el.tsVar && el.tsVar.value) || state.varKey;
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `serie_temporal_${k}.csv`);
  }

  /* ------------------------------ Eventos -------------------------------- */
  el.btnToggleSidebar.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
    setTimeout(() => map.invalidateSize(), 260);
  });

  el.btnAbout.addEventListener('click', () => {
    populateModalTables();
    el.aboutModal.hidden = false;
  });
  el.btnAboutClose.addEventListener('click', () => { el.aboutModal.hidden = true; });
  el.aboutModal.addEventListener('click', e => {
    if (e.target === el.aboutModal) el.aboutModal.hidden = true;
  });

  if ($('explainToggle') && $('explainCard')) {
    // En móvil iniciar colapsado para dejar el mapa libre
    if (window.innerWidth <= 820) {
      $('explainCard').classList.add('collapsed');
      $('btnExplainToggle').textContent = '▸';
    }
    $('explainToggle').addEventListener('click', () => {
      const collapsed = $('explainCard').classList.toggle('collapsed');
      $('btnExplainToggle').textContent = collapsed ? '▸' : '▾';
    });
  }

  if ($('btnHelp') && $('helpModal')) {
    $('btnHelp').addEventListener('click', () => { $('helpModal').hidden = false; });
    $('btnHelpClose').addEventListener('click', () => { $('helpModal').hidden = true; });
    $('helpModal').addEventListener('click', e => {
      if (e.target === $('helpModal')) $('helpModal').hidden = true;
    });
  }

  // Controles interactivos dentro del modal Modelos e índices
  const modalTabs = $('modalTabs');
  if (modalTabs) {
    modalTabs.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        modalTabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.dataset.mtab;
        document.querySelectorAll('.mtab-pane').forEach(p => { p.hidden = p.dataset.mpane !== target; });
      });
    });
  }
  ['mSat', 'mMode'].forEach(id => {
    const node = $(id);
    if (node) node.addEventListener('change', () => { renderModalModelsTable(); renderClusterAndCorr(); });
  });
  ['mSearch', 'mOnlyBest', 'mOnlyR2', 'mOnlyReport', 'mVars'].forEach(id => {
    const node = $(id);
    if (node) node.addEventListener(id === 'mSearch' ? 'input' : 'change', renderModalModelsTable);
  });
  if ($('btnClusterPNG')) {
    $('btnClusterPNG').addEventListener('click', () => {
      $('clusterCanvas').toBlob(b => downloadBlob(b, `clusters_${$('mSat').value}_${$('mMode').value}.png`));
    });
  }
  if ($('btnCorrPNG')) {
    $('btnCorrPNG').addEventListener('click', () => {
      $('corrCanvas').toBlob(b => downloadBlob(b, `correlacion_${$('mSat').value}_${$('mMode').value}.png`));
    });
  }

  // --- Optimizador interactivo (Figura 4) ---
  function populateOptProps() {
    if (!el.optProp) return;
    el.optProp.innerHTML = '';
    const seen = new Set();
    for (const [k, m] of Object.entries(MODELS)) {
      const code = modelPropCode(k);
      if (seen.has(code)) continue;
      seen.add(code);
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = `${m.name} (${m.unit})`;
      el.optProp.appendChild(opt);
    }
  }

  el.btnOpt.addEventListener('click', () => {
    el.optSat.value = state.sat;
    el.optMode.value = state.modelType;
    if (state.tab === 'model') {
      const curCode = modelPropCode(state.varKey);
      if ([...el.optProp.options].some(o => o.value === curCode)) el.optProp.value = curCode;
    }
    el.optModal.hidden = false;
  });
  el.btnOptClose.addEventListener('click', () => { el.optModal.hidden = true; });
  el.optModal.addEventListener('click', e => {
    if (e.target === el.optModal) el.optModal.hidden = true;
  });

  el.btnOptRun.addEventListener('click', () => {
    const propCode = el.optProp.value;
    const sat = el.optSat.value;
    const mode = el.optMode.value;
    const k = Number(el.optK.value);
    const vifMax = parseFloat(el.optVif.value) || 5.0;
    const distThreshold = parseFloat(el.optDist.value) || 0.30;

    try {
      const t0 = performance.now();
      const res = optimizeModel({ propCode, sat, mode, k, vifMax, distThreshold });
      const ms = Math.round(performance.now() - t0);
      const baseM = Object.values(MODELS).find(m => m.name && Object.keys(MODELS).some(key => modelPropCode(key) === propCode && MODELS[key] === m)) || { name: propCode, unit: '–', cmap: 'viridis' };
      const customModel = {
        name: `${baseM.name} (opt. Fig. 4)`,
        unit: baseM.unit,
        type: mode,
        nvars: k,
        n: res.n,
        best: false,
        r2: res.r2,
        rmse: res.rmse,
        intercept: res.intercept,
        terms: res.terms,
        cmap: baseM.cmap,
      };
      state.lastOpt = { propCode, sat, mode, model: customModel };
      el.btnOptApply.hidden = false;

      const vifRows = res.vifs
        .map(v => `<tr><td><b>${INDICES[v.name] ? INDICES[v.name].name : v.name}</b></td><td>Clúster ${v.cluster}</td><td>${fmt(v.vif, 2)}</td></tr>`)
        .join('');
      el.optResult.innerHTML = `
        <div class="var-info">
          <div class="var-metrics">
            <div class="var-metric"><span class="mk">R²</span><span class="mv ${res.r2 >= 0.6 ? 'ok' : 'warn'}">${fmt(res.r2, 4)}</span></div>
            <div class="var-metric"><span class="mk">RMSE</span><span class="mv">${fmt(res.rmse, res.rmse < 1 ? 4 : 2)} ${baseM.unit !== '–' ? baseM.unit : ''}</span></div>
            <div class="var-metric"><span class="mk">Evaluación</span><span class="mv">${res.combosTested} comb · ${ms} ms</span></div>
          </div>
          <div class="var-eq-box">
            <div class="var-eq-label">Ecuación óptima (n = ${res.n}, ${res.nClusters} clústeres independientes, VIF ≤ ${vifMax})</div>
            <div class="eq">y = ${modelEquation(customModel, true)}</div>
          </div>
          <table style="margin-top:4px;"><thead><tr><th>Predictor seleccionado</th><th>Clúster</th><th>VIF</th></tr></thead><tbody>${vifRows}</tbody></table>
        </div>
      `;
    } catch (err) {
      state.lastOpt = null;
      el.btnOptApply.hidden = true;
      el.optResult.innerHTML = `<div class="var-note">${err.message}</div>`;
    }
  });

  el.btnOptApply.addEventListener('click', () => {
    if (!state.lastOpt) return;
    const { propCode, sat, mode, model } = state.lastOpt;
    const key = `${propCode}_opt`;
    getModelsForSat(sat)[key] = model;
    el.optModal.hidden = true;

    // Sincronizar satélite y modo si cambiaron
    const needFetch = state.sat !== sat || state.agg !== (mode === 'estacional' ? 'season' : 'single');
    state.sat = sat;
    el.segSat.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.sat === sat));
    el.landsatPlatforms.hidden = sat !== 'landsat';

    state.agg = mode === 'estacional' ? 'season' : 'single';
    state.modelType = mode;
    el.segAgg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.agg === state.agg));

    // Cambiar a pestaña Predicción e insertar la opción personalizada
    el.varTabs.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === 'model'));
    populateVars('model');
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = `★ ${model.name}  —  R² ${model.r2.toFixed(2).replace('.', ',')}`;
    el.selVar.insertBefore(opt, el.selVar.firstChild);
    el.selVar.value = key;
    state.varKey = key;
    syncDefaultCmap();
    updateVarInfo();

    if (needFetch || !state.currentRasters.length) runPipeline(false);
    else renderLayer(false);
  });

  // --- Selector de satélite (Landsat 9/8 vs Sentinel-2 L2A) ---
  el.segSat.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.sat === btn.dataset.sat) return;
      el.segSat.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.sat = btn.dataset.sat;
      el.landsatPlatforms.hidden = state.sat !== 'landsat';
      const prevProp = state.tab === 'model' ? modelPropCode(state.varKey) : null;
      populateVars(state.tab, prevProp);
      populateTsVars(state.varKey);
      runPipeline(false);
    });
  });

  document.querySelectorAll('.chip[data-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      el.inpDate.value = btn.dataset.date;
      runPipeline(false);
    });
  });

  el.chipToday.addEventListener('click', () => {
    el.inpDate.value = todayISO();
    runPipeline(false);
  });

  el.rngCloud.addEventListener('input', () => {
    el.lblCloud.textContent = el.rngCloud.value;
  });

  el.segAgg.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      el.segAgg.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.agg = btn.dataset.agg;
      state.modelType = state.agg === 'season' ? 'estacional' : 'puntual';
      el.aggHint.textContent = state.agg === 'season'
        ? 'Promedia escenas despejadas del trimestre y aplica los modelos estacionales.'
        : 'Usa la escena Landsat más cercana y aplica los modelos puntuales (VIF).';
      if (state.tab === 'model') {
        const prevProp = modelPropCode(state.varKey);
        populateVars('model', prevProp);
      }
      populateTsVars(state.varKey);
      runPipeline(false);
    });
  });

  el.varTabs.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      el.varTabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      populateVars(btn.dataset.tab);
      if (state.currentRasters.length) renderLayer();
    });
  });

  el.segModelVars.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      el.segModelVars.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.modelVars = btn.dataset.nvars;
      const prevProp = modelPropCode(state.varKey);
      populateVars('model', prevProp);
      if (state.currentRasters.length) renderLayer();
    });
  });

  el.selVar.addEventListener('change', () => {
    state.varKey = el.selVar.value;
    syncDefaultCmap();
    updateVarInfo();
    if (state.currentRasters.length) renderLayer();
  });

  el.selDomain.addEventListener('change', () => {
    runPipeline(true);
  });

  el.selCmap.addEventListener('change', () => { if (state.currentRasters.length) renderLayer(); });
  el.chkReverse.addEventListener('change', () => { if (state.currentRasters.length) renderLayer(); });
  el.chkWater.addEventListener('change', () => { if (state.currentRasters.length) renderLayer(); });
  el.chkClouds.addEventListener('change', () => { if (state.currentRasters.length) renderLayer(); });

  el.selStretch.addEventListener('change', () => {
    el.manualRange.hidden = el.selStretch.value !== 'manual';
    if (state.currentRasters.length) renderLayer();
  });

  el.inpMin.addEventListener('change', () => { if (state.currentRasters.length) renderLayer(); });
  el.inpMax.addEventListener('change', () => { if (state.currentRasters.length) renderLayer(); });

  el.rngOpacity.addEventListener('input', () => {
    el.lblOpacity.textContent = el.rngOpacity.value;
    const op = Number(el.rngOpacity.value) / 100;
    for (const ov of state.overlays) ov.setOpacity(op);
  });

  el.chkPoints.addEventListener('change', () => {
    if (el.chkPoints.checked) pointsLayer.addTo(map);
    else map.removeLayer(pointsLayer);
  });
  if (el.chkSalarShp) {
    el.chkSalarShp.addEventListener('change', () => {
      if (el.chkSalarShp.checked) salarShpLayer.addTo(map);
      else map.removeLayer(salarShpLayer);
    });
  }
  if (el.chkCuencaShp) {
    el.chkCuencaShp.addEventListener('change', () => {
      if (el.chkCuencaShp.checked) cuencaShpLayer.addTo(map);
      else map.removeLayer(cuencaShpLayer);
    });
  }

  el.btnRun.addEventListener('click', () => runPipeline(false));
  el.btnPNG.addEventListener('click', exportPNG);
  el.btnTIF.addEventListener('click', exportGeoTIFF);
  el.btnCSV.addEventListener('click', exportPointsCSV);
  if (el.btnValPNG) {
    el.btnValPNG.addEventListener('click', () => {
      if (!el.valChart) return;
      el.valChart.toBlob(blob => {
        downloadBlob(blob, `validacion_${state.varKey}_${state.sat}.png`);
      });
    });
  }

  el.btnTsOpen.addEventListener('click', () => {
    el.tsPanel.hidden = false;
    el.btnTsOpen.hidden = true;
    populateTsVars(state.varKey);
    runTimeSeries();
  });
  el.btnTsClose.addEventListener('click', () => {
    el.tsPanel.hidden = true;
    el.btnTsOpen.hidden = false;
  });
  el.btnTsRun.addEventListener('click', runTimeSeries);
  el.tsVar.addEventListener('change', runTimeSeries);
  el.tsWhere.addEventListener('change', runTimeSeries);
  el.btnTsCsv.addEventListener('click', exportTsCSV);

  /* --------------------------- Inicialización ---------------------------- */
  el.inpDate.max = todayISO();
  el.tsTo.value = todayISO();
  populateCmaps();
  populateVars('model');
  populateTsVars(state.varKey);
  populateOptProps();
  populateModalTables();

  // Cargar mapa inicial automáticamente para la campaña de julio 2025
  runPipeline(false);
})();
