/* =========================================================================
   Optimizador lineal en el navegador según Figura 4 del informe:
   Minimizar RMSE = sqrt(1/m * sum((X_i - Y_i)^2))
   s.a. X_i = b0 + sum_{k=1..K} b_k * I_{ki}
        sum(z_j) = K, sum_{j in C_c}(z_j) <= 1, VIF(I_k) <= vifMax, m >= 5
   ========================================================================= */

(function (global) {
  'use strict';

  function invertMatrix(M) {
    const n = M.length;
    const A = M.map((row, i) => [
      ...row.map(Number),
      ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
      }
      if (Math.abs(A[piv][i]) < 1e-12) return null;
      if (piv !== i) [A[i], A[piv]] = [A[piv], A[i]];
      const div = A[i][i];
      for (let c = 0; c < 2 * n; c++) A[i][c] /= div;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = A[r][i];
        for (let c = 0; c < 2 * n; c++) A[r][c] -= f * A[i][c];
      }
    }
    return A.map(row => row.slice(n));
  }

  function pearson(a, b) {
    const n = a.length;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) {
      const xa = a[i] - ma, xb = b[i] - mb;
      num += xa * xb; da += xa * xa; db += xb * xb;
    }
    const den = Math.sqrt(da * db);
    return den > 1e-12 ? num / den : 0;
  }

  function clusterFeatures(cols, distThreshold = 0.3) {
    const p = cols.length;
    const D = Array.from({ length: p }, () => new Float64Array(p));
    for (let i = 0; i < p; i++) {
      for (let j = i + 1; j < p; j++) {
        const d = 1 - Math.min(1, Math.abs(pearson(cols[i], cols[j])));
        D[i][j] = d;
        D[j][i] = d;
      }
    }
    const clusters = Array.from({ length: p }, (_, i) => [i]);
    while (true) {
      let bestD = 9, bi = -1, bj = -1;
      for (let i = 0; i < clusters.length; i++) {
        for (let j = i + 1; j < clusters.length; j++) {
          let d = 0;
          for (const a of clusters[i]) {
            for (const b of clusters[j]) {
              if (D[a][b] > d) d = D[a][b];
            }
          }
          if (d < bestD) { bestD = d; bi = i; bj = j; }
        }
      }
      if (bestD < distThreshold) {
        clusters[bi] = clusters[bi].concat(clusters[bj]);
        clusters.splice(bj, 1);
      } else {
        break;
      }
    }
    const cid = new Int32Array(p);
    clusters.forEach((cl, idx) => cl.forEach(i => { cid[i] = idx; }));
    return { cid, nClusters: clusters.length };
  }

  function computeVIFs(subCols) {
    const k = subCols.length;
    const R = Array.from({ length: k }, (_, i) =>
      Array.from({ length: k }, (_, j) => (i === j ? 1 : pearson(subCols[i], subCols[j])))
    );
    const inv = invertMatrix(R);
    if (!inv) return null;
    return inv.map((row, i) => row[i]);
  }

  function fitOLS(subCols, y) {
    const n = y.length;
    const p = subCols.length + 1;
    const XtX = Array.from({ length: p }, () => new Float64Array(p));
    const Xty = new Float64Array(p);

    for (let i = 0; i < n; i++) {
      const row = [1];
      for (let j = 0; j < subCols.length; j++) row.push(subCols[j][i]);
      for (let a = 0; a < p; a++) {
        Xty[a] += row[a] * y[i];
        for (let b = a; b < p; b++) XtX[a][b] += row[a] * row[b];
      }
    }
    for (let a = 0; a < p; a++) {
      for (let b = 0; b < a; b++) XtX[a][b] = XtX[b][a];
    }
    const inv = invertMatrix(XtX.map(r => Array.from(r)));
    if (!inv) return null;
    const beta = new Float64Array(p);
    for (let a = 0; a < p; a++) {
      let s = 0;
      for (let b = 0; b < p; b++) s += inv[a][b] * Xty[b];
      beta[a] = s;
    }
    let sse = 0;
    for (let i = 0; i < n; i++) {
      let pred = beta[0];
      for (let j = 0; j < subCols.length; j++) pred += beta[j + 1] * subCols[j][i];
      const e = pred - y[i];
      sse += e * e;
    }
    return { beta, sse, rmse: Math.sqrt(sse / n) };
  }

  function combinations(n, k) {
    const res = [];
    const cur = [];
    function rec(start) {
      if (cur.length === k) { res.push(cur.slice()); return; }
      for (let i = start; i <= n - (k - cur.length); i++) {
        cur.push(i);
        rec(i + 1);
        cur.pop();
      }
    }
    rec(0);
    return res;
  }

  /**
   * Ejecuta la optimización de Figura 4 para una propiedad biofísica.
   * @param {Object} opts { propCode, sat ('landsat'|'sentinel2'), mode ('puntual'|'estacional'), k (2|3|4), vifMax (5.0), distThreshold (0.3) }
   */
  function optimizeModel({ propCode, sat = 'landsat', mode = 'puntual', k = 4, vifMax = 5.0, distThreshold = 0.3 }) {
    const calTable = typeof CALIBRATION_BANDS !== 'undefined' && CALIBRATION_BANDS[sat] && CALIBRATION_BANDS[sat][mode];
    if (!calTable) throw new Error(`Sin datos de calibración para ${sat}/${mode}`);

    const featNames = [...BAND_KEYS, ...Object.keys(INDICES)];
    const Xrows = [];
    const y = [];

    for (const [site, obsList] of Object.entries(OBSERVED_DATA)) {
      for (const obs of obsList) {
        const yv = obs[propCode];
        if (yv === undefined || !isFinite(yv)) continue;
        const campKey = obs.date.startsWith('2025') ? 'jul' : 'may';
        const bArr = calTable[campKey] && calTable[campKey][site];
        if (!bArr) continue;
        const bObj = { B1: bArr[0], B2: bArr[1], B3: bArr[2], B4: bArr[3], B5: bArr[4], B6: bArr[5], B7: bArr[6] };
        const row = featNames.map(fn => bandOrIndex(fn, bObj));
        if (row.some(v => !isFinite(v))) continue;
        Xrows.push(row);
        y.push(yv);
      }
    }

    const m = y.length;
    if (m < 5) throw new Error(`Se requieren m ≥ 5 observaciones (solo hay ${m}).`);

    const cols = featNames.map((_, j) => Xrows.map(r => r[j]));
    const { cid, nClusters } = clusterFeatures(cols, distThreshold);
    const yMean = y.reduce((a, b) => a + b, 0) / m;
    const sst = y.reduce((a, v) => a + (v - yMean) ** 2, 0);

    let best = null;
    let combosTested = 0;

    for (const comb of combinations(featNames.length, k)) {
      // Restricción de clústeres independientes: sum_{j in C_c} z_j <= 1
      const seen = new Set();
      let dup = false;
      for (const idx of comb) {
        if (seen.has(cid[idx])) { dup = true; break; }
        seen.add(cid[idx]);
      }
      if (dup) continue;

      const subCols = comb.map(i => cols[i]);
      const vifs = computeVIFs(subCols);
      if (!vifs || Math.max(...vifs) > vifMax) continue;

      combosTested++;
      const fit = fitOLS(subCols, y);
      if (!fit) continue;
      if (!best || fit.rmse < best.rmse) {
        best = {
          comb,
          vifs,
          beta: fit.beta,
          rmse: fit.rmse,
          r2: 1 - fit.sse / sst,
        };
      }
    }

    if (!best) {
      throw new Error(`No se encontró ninguna combinación válida con K=${k} y VIF ≤ ${vifMax}.`);
    }

    return {
      n: m,
      nClusters,
      combosTested,
      r2: best.r2,
      rmse: best.rmse,
      intercept: best.beta[0],
      terms: best.comb.map((idx, i) => [best.beta[i + 1], featNames[idx]]),
      vifs: best.comb.map((idx, i) => ({
        name: featNames[idx],
        cluster: cid[idx] + 1,
        vif: best.vifs[i],
      })),
    };
  }

  function computeCorrelationAndClusters(sat = 'landsat', mode = 'puntual', distThreshold = 0.3) {
    const calTable = typeof CALIBRATION_BANDS !== 'undefined' && CALIBRATION_BANDS[sat] && CALIBRATION_BANDS[sat][mode];
    if (!calTable) return null;

    // Orden idéntico a la Figura 6 del informe: 19 índices + 7 bandas
    const featNames = [...Object.keys(INDICES), ...BAND_KEYS];
    const Xrows = [];
    for (const [site, obsList] of Object.entries(OBSERVED_DATA)) {
      for (const obs of obsList) {
        const campKey = obs.date.startsWith('2025') ? 'jul' : 'may';
        const bArr = calTable[campKey] && calTable[campKey][site];
        if (!bArr) continue;
        const bObj = { B1: bArr[0], B2: bArr[1], B3: bArr[2], B4: bArr[3], B5: bArr[4], B6: bArr[5], B7: bArr[6] };
        const row = featNames.map(fn => bandOrIndex(fn, bObj));
        if (row.some(v => !isFinite(v))) continue;
        Xrows.push(row);
      }
    }
    const p = featNames.length;
    const cols = featNames.map((_, j) => Xrows.map(r => r[j]));
    const R = Array.from({ length: p }, (_, i) =>
      Array.from({ length: p }, (_, j) => (i === j ? 1 : pearson(cols[i], cols[j])))
    );
    const { cid, nClusters } = clusterFeatures(cols, distThreshold);
    return { featNames, R, cid: Array.from(cid), nClusters, n: Xrows.length };
  }

  global.optimizeModel = optimizeModel;
  global.computeCorrelationAndClusters = computeCorrelationAndClusters;
})(window);
