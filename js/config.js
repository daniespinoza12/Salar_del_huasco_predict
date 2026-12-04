/* =========================================================================
   Configuración: bandas, índices, modelos de regresión y puntos de muestreo
   Fuente: Espinoza, Giraldo, Bonacic & Suárez (2026). "Caracterización
   satelital de las propiedades biofísicas del suelo en el Salar del Huasco".
   ========================================================================= */

// Escala Colección 2 Nivel 2 (reflectancia de superficie)
const SR_SCALE = 0.0000275;
const SR_OFFSET = -0.2;

// Endpoints públicos de Microsoft Planetary Computer (sin autenticación)
const STAC_URL = 'https://planetarycomputer.microsoft.com/api/stac/v1/search';
const DATA_API = 'https://planetarycomputer.microsoft.com/api/data/v1';
const COLLECTION = 'landsat-c2-l2';

// Orden de assets solicitados al servidor (Landsat 8/9 OLI)
const ASSETS = ['coastal', 'blue', 'green', 'red', 'nir08', 'swir16', 'swir22', 'qa_pixel'];
const BAND_KEYS = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'];

// Fechas de las campañas de terreno (Landsat 9 más cercano)
const CAMPAIGNS = [
  { label: 'Campaña jul-2025', date: '2025-07-17' },
  { label: 'Campaña may-2026', date: '2026-05-17' },
];

// Dominios de visualización [minLon, minLat, maxLon, maxLat]
const DOMAINS = {
  salar:      { name: 'Salar del Huasco', bbox: [-68.900, -20.353, -68.784, -20.244] },
  collacagua: { name: 'Sector Collacagua', bbox: [-68.866, -20.199, -68.813, -20.136] },
  cuenca:     { name: 'Salar + Collacagua', bbox: [-68.923, -20.366, -68.770, -20.122] },
  view:       { name: 'Vista actual del mapa', bbox: null },
};

/* ------------------------------ Bandas --------------------------------- */
const BANDS = {
  B1: { name: 'B1 – Aerosol costero', wl: '0,435–0,451 µm', fn: b => b.B1 },
  B2: { name: 'B2 – Azul', wl: '0,452–0,512 µm', fn: b => b.B2 },
  B3: { name: 'B3 – Verde', wl: '0,533–0,590 µm', fn: b => b.B3 },
  B4: { name: 'B4 – Rojo', wl: '0,636–0,673 µm', fn: b => b.B4 },
  B5: { name: 'B5 – NIR', wl: '0,851–0,879 µm', fn: b => b.B5 },
  B6: { name: 'B6 – SWIR 1', wl: '1,566–1,651 µm', fn: b => b.B6 },
  B7: { name: 'B7 – SWIR 2', wl: '2,107–2,294 µm', fn: b => b.B7 },
};

/* ------------------------------ Índices -------------------------------- */
const nd = (a, c) => (a - c) / (a + c);
const sqrtS = v => (v >= 0 ? Math.sqrt(v) : NaN);
const EPS_NDGI = 0.63;
const L_SAVI = 0.5;

const INDICES = {
  NDVI:   { name: 'NDVI', formula: '(B5 − B4) / (B5 + B4)', ref: 'Mosre et al. (2021)', desc: 'Contraste rojo–NIR para realzar la vegetación.', fn: b => nd(b.B5, b.B4), cmap: 'rdylgn' },
  GNDVI:  { name: 'GNDVI', formula: '(B5 − B3) / (B5 + B3)', ref: 'Elhag et al. (2019)', desc: 'Sensible al contenido de clorofila.', fn: b => nd(b.B5, b.B3), cmap: 'rdylgn' },
  NDWI:   { name: 'NDWI', formula: '(B3 − B5) / (B3 + B5)', ref: 'McFeeters (1996)', desc: 'Realza cuerpos de agua. Se usa la forma de McFeeters (verde–NIR), coherente con la correlación −1 respecto del GNDVI y con la máscara de agua NDWI > 0 del informe.', fn: b => nd(b.B3, b.B5), cmap: 'blues' },
  NDMI:   { name: 'NDMI', formula: '(B5 − B6) / (B5 + B6)', ref: 'Wilson & Sader (2002)', desc: 'Humedad superficial (NIR–SWIR1).', fn: b => nd(b.B5, b.B6), cmap: 'brbg' },
  NDTI:   { name: 'NDTI', formula: '(B4 − B3) / (B4 + B3)', ref: 'Elhag et al. (2019)', desc: 'Turbidez del agua en lagunas.', fn: b => nd(b.B4, b.B3), cmap: 'viridis' },
  NDGI:   { name: 'NDGI', formula: '(ε·B3 + (1−ε)·B5 − B4) / (ε·B3 + (1−ε)·B5 + B4), ε = 0,63', ref: 'Mosre et al. (2021)', desc: 'Maximiza el contraste vegetación–fondo.', fn: b => { const g = EPS_NDGI * b.B3 + (1 - EPS_NDGI) * b.B5; return (g - b.B4) / (g + b.B4); }, cmap: 'rdylgn' },
  SAVI:   { name: 'SAVI', formula: '((B5 − B4) / (B5 + B4 + L)) · (1 + L), L = 0,5', ref: 'Mosre et al. (2021)', desc: 'NDVI corregido por suelo para zonas áridas.', fn: b => ((b.B5 - b.B4) / (b.B5 + b.B4 + L_SAVI)) * (1 + L_SAVI), cmap: 'rdylgn' },
  EVI:    { name: 'EVI', formula: '2,5 · (B5 − B4) / (B5 + 6·B4 − 7,5·B2 + 1)', ref: 'Mosre et al. (2021)', desc: 'Índice de vegetación mejorado.', fn: b => 2.5 * (b.B5 - b.B4) / (b.B5 + 6 * b.B4 - 7.5 * b.B2 + 1), cmap: 'rdylgn' },
  SI_1:   { name: 'SI_1', formula: '√(B2 · B4)', ref: 'Khan et al. (2005)', desc: 'Salinidad / alcalinidad.', fn: b => sqrtS(b.B2 * b.B4), cmap: 'magma' },
  SI_2:   { name: 'SI_2', formula: '√(B3 · B4)', ref: 'Khan et al. (2005)', desc: 'Salinidad (sodicidad).', fn: b => sqrtS(b.B3 * b.B4), cmap: 'magma' },
  SI_3:   { name: 'SI_3', formula: '√(B3² + B4² + B5²)', ref: 'Douaoui et al. (2006)', desc: 'Brillo del suelo asociado a salinidad.', fn: b => Math.sqrt(b.B3 ** 2 + b.B4 ** 2 + b.B5 ** 2), cmap: 'magma' },
  SI_4:   { name: 'SI_4', formula: '√(B3² + B4²)', ref: 'Douaoui et al. (2006)', desc: 'Brillo del suelo asociado a salinidad.', fn: b => Math.sqrt(b.B3 ** 2 + b.B4 ** 2), cmap: 'magma' },
  SI_5:   { name: 'SI_5', formula: 'B2 / B4', ref: 'Douaoui et al. (2006)', desc: 'Brillo del suelo asociado a salinidad.', fn: b => b.B2 / b.B4, cmap: 'magma' },
  NDSI:   { name: 'NDSI', formula: '(B4 − B5) / (B4 + B5)', ref: 'Allbed et al. (2014)', desc: 'Indicador indirecto de salinidad.', fn: b => nd(b.B4, b.B5), cmap: 'magma' },
  Indice_SI_Nuevo: { name: 'Índice SI Nuevo', formula: 'B6 / B7', ref: 'Index DataBase', desc: 'Aísla píxeles con arcillas o humedad/salinidad.', fn: b => b.B6 / b.B7, cmap: 'inferno' },
  'Indice_Fe2+':   { name: 'Índice Fe²⁺', formula: '(B7 / B5) + (B3 / B4)', ref: 'Index DataBase', desc: 'Minerales ferrosos en suelos secos (gravas, arenas).', fn: b => b.B7 / b.B5 + b.B3 / b.B4, cmap: 'oranges' },
  'Indice_Fe3+':   { name: 'Índice Fe³⁺', formula: 'B4 / B3', ref: 'Index DataBase', desc: 'Óxidos de hierro férrico.', fn: b => b.B4 / b.B3, cmap: 'oranges' },
  Indice_Simple:   { name: 'Índice Simple', formula: 'B6 / B5', ref: 'Index DataBase', desc: 'Relación SWIR1/NIR (Fe²⁺).', fn: b => b.B6 / b.B5, cmap: 'viridis' },
  Indice_GVMI:     { name: 'Índice GVMI', formula: '((B5 + 0,1) − (B7 + 0,02)) / ((B5 + 0,1) + (B7 + 0,02))', ref: 'Index DataBase', desc: 'Contenido de agua en plantas y suelo.', fn: b => ((b.B5 + 0.1) - (b.B7 + 0.02)) / ((b.B5 + 0.1) + (b.B7 + 0.02)), cmap: 'brbg' },
};

/* ------------------------- Modelos de regresión ------------------------ */
// Mejor modelo (3 o 4 variables, VIF ≤ 5) por propiedad biofísica.
// Predicción acotada a ≥ 0 (y ≤ 100 si la unidad es %).
const MODELS = {
  SO4_e4: { name: 'Sulfato SO₄²⁻', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.8406, rmse: 60.0123, intercept: -1893.0108, terms: [[760.0857, 'B5'], [-1315.2584, 'EVI'], [436.9044, 'Indice_SI_Nuevo'], [1093.286, 'Indice_Fe3+']], cmap: 'plasma' },
  SO4_e3: { name: 'Sulfato SO₄²⁻', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.8117, rmse: 65.2354, intercept: -1787.2895, terms: [[865.9256, 'B4'], [327.1672, 'Indice_SI_Nuevo'], [1027.9024, 'Indice_Fe3+']], cmap: 'plasma' },
  CE_e4: { name: 'Conductividad eléctrica', unit: 'dS/m', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7986, rmse: 2.0995, intercept: -21.7603, terms: [[22.5512, 'B6'], [-50.6267, 'EVI'], [-14.8701, 'SI_5'], [25.6234, 'Indice_SI_Nuevo']], cmap: 'inferno' },
  Silt_e4: { name: 'Limo', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7973, rmse: 5.8814, intercept: 135.7492, terms: [[97.6887, 'B6'], [-157.5336, 'EVI'], [-63.1771, 'SI_5'], [-62.701, 'Indice_Fe2+']], cmap: 'ylorbr' },
  Ca_e4: { name: 'Calcio soluble Ca²⁺', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7843, rmse: 6.2214, intercept: -87.264, terms: [[-112.4942, 'B1'], [86.7753, 'B6'], [-302.7376, 'EVI'], [95.8855, 'Indice_SI_Nuevo']], cmap: 'plasma' },
  Na_e4: { name: 'Sodio soluble Na⁺', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7834, rmse: 86.7113, intercept: -1402.9387, terms: [[-1762.4571, 'B3'], [1600.1713, 'B6'], [-2306.6895, 'EVI'], [1418.6896, 'Indice_SI_Nuevo']], cmap: 'plasma' },
  CIC_e4: { name: 'Bases intercambiables (CIC)', unit: 'cmol(+)/kg', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7751, rmse: 2.92, intercept: -19.3072, terms: [[-56.1867, 'B3'], [90.0414, 'B6'], [-175.6793, 'NDGI'], [57.7363, 'Indice_GVMI']], cmap: 'viridis' },
  Sand_e4: { name: 'Arena', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7595, rmse: 6.858, intercept: 141.5954, terms: [[115.3931, 'B3'], [-189.7203, 'B6'], [335.3542, 'NDGI'], [-133.2254, 'Indice_GVMI']], cmap: 'oranges' },
  CE_e3: { name: 'Conductividad eléctrica', unit: 'dS/m', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.7574, rmse: 2.3041, intercept: -31.0045, terms: [[14.1643, 'B6'], [-100.2953, 'NDGI'], [22.8797, 'Indice_SI_Nuevo']], cmap: 'inferno' },
  K_e4: { name: 'Potasio soluble K⁺', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7471, rmse: 32.2912, intercept: -891.2165, terms: [[333.501, 'B5'], [-469.2267, 'EVI'], [106.4503, 'Indice_SI_Nuevo'], [593.2988, 'Indice_Fe3+']], cmap: 'plasma' },
  K_e3: { name: 'Potasio soluble K⁺', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.731, rmse: 33.304, intercept: -1011.6203, terms: [[437.5716, 'B3'], [72.843, 'Indice_SI_Nuevo'], [700.9672, 'Indice_Fe3+']], cmap: 'plasma' },
  Silt_e3: { name: 'Limo', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.7291, rmse: 6.7987, intercept: -72.9283, terms: [[-661.6789, 'NDGI'], [148.9234, 'SAVI'], [55.3268, 'Indice_SI_Nuevo']], cmap: 'ylorbr' },
  CIC_e3: { name: 'Bases intercambiables (CIC)', unit: 'cmol(+)/kg', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.7257, rmse: 3.225, intercept: -28.9752, terms: [[39.45, 'B6'], [55.2271, 'NDTI'], [18.0258, 'Indice_SI_Nuevo']], cmap: 'viridis' },
  B_e4: { name: 'Boro', unit: 'mg/kg', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.7221, rmse: 27.0478, intercept: 166.9294, terms: [[340.6064, 'B6'], [-660.702, 'SAVI'], [-413.8724, 'SI_5'], [416.0874, 'Indice_GVMI']], cmap: 'inferno' },
  Sand_e3: { name: 'Arena', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.7138, rmse: 7.4817, intercept: 27.5882, terms: [[35.4043, 'B1'], [-114.4702, 'B6'], [49.398, 'Indice_Fe2+']], cmap: 'oranges' },
  Na_e3: { name: 'Sodio soluble Na⁺', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.6971, rmse: 102.5308, intercept: -1238.6033, terms: [[1501.0367, 'B6'], [-791.0016, 'SI_3'], [1116.1739, 'Indice_SI_Nuevo']], cmap: 'plasma' },
  B_e3: { name: 'Boro', unit: 'mg/kg', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.6928, rmse: 28.4353, intercept: -8.3348, terms: [[-310.7555, 'SI_5'], [543.0964, 'NDSI'], [259.6493, 'Indice_SI_Nuevo']], cmap: 'inferno' },
  Ca_e3: { name: 'Calcio soluble Ca²⁺', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.6682, rmse: 7.717, intercept: 39.8529, terms: [[-284.4556, 'NDVI'], [-120.6975, 'SI_5'], [63.7357, 'Indice_SI_Nuevo']], cmap: 'plasma' },
  BD_e4: { name: 'Densidad aparente', unit: 'g/cm³', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.6304, rmse: 0.1335, intercept: 2.2434, terms: [[-1.9838, 'B4'], [8.4379, 'NDGI'], [3.2538, 'NDSI'], [0.0742, 'Indice_SI_Nuevo']], cmap: 'ylorbr' },
  BD_e3: { name: 'Densidad aparente', unit: 'g/cm³', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.6294, rmse: 0.1336, intercept: 2.3607, terms: [[-3.7292, 'NDVI'], [9.9275, 'NDGI'], [-2.0344, 'SI_2']], cmap: 'ylorbr' },
  Cl_e4: { name: 'Cloruro Cl⁻', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.6077, rmse: 90.7419, intercept: -1126.9436, terms: [[1594.3503, 'B6'], [-1673.5594, 'EVI'], [-1129.0766, 'SI_3'], [1222.642, 'Indice_SI_Nuevo']], cmap: 'magma' },
  WSA_e4: { name: 'Estabilidad de agregados (WSA)', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.5886, rmse: 13.8403, intercept: -49.8417, terms: [[128.3145, 'B2'], [-146.1401, 'B6'], [165.678, 'NDGI'], [86.4515, 'Indice_Fe2+']], cmap: 'rdylgn' },
  HCO3_e4: { name: 'Bicarbonato HCO₃⁻', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.5859, rmse: 3.518, intercept: 55.7113, terms: [[68.5618, 'B6'], [-189.7679, 'NDGI'], [-37.2972, 'SI_3'], [-33.3647, 'Indice_Fe2+']], cmap: 'viridis' },
  WSA_e3: { name: 'Estabilidad de agregados (WSA)', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.5814, rmse: 13.9607, intercept: -35.2665, terms: [[119.7368, 'B2'], [-151.2702, 'B6'], [78.6672, 'Indice_Fe2+']], cmap: 'rdylgn' },
  Mg_e4: { name: 'Magnesio soluble Mg²⁺', unit: 'meq/L', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.5751, rmse: 7.4843, intercept: -5.245, terms: [[33.9852, 'B3'], [-181.0776, 'SAVI'], [-76.282, 'SI_5'], [52.353, 'Indice_SI_Nuevo']], cmap: 'plasma' },
  WP_e4: { name: 'Punto de marchitez 15 bar', unit: 'cm³/cm³', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.574, rmse: 4.6619, intercept: 5.987, terms: [[45.4426, 'B3'], [-49.1688, 'SAVI'], [-48.7235, 'SI_5'], [18.6201, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  Mg_e3: { name: 'Magnesio soluble Mg²⁺', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.5508, rmse: 7.6952, intercept: -14.8662, terms: [[-213.3275, 'SAVI'], [-66.3434, 'SI_5'], [64.5899, 'Indice_SI_Nuevo']], cmap: 'plasma' },
  WP_e3: { name: 'Punto de marchitez 15 bar', unit: 'cm³/cm³', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.5506, rmse: 4.7878, intercept: 2.4849, terms: [[53.7259, 'B3'], [-37.8664, 'SI_5'], [10.6018, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  FC_e4: { name: 'Capacidad de campo 0,3 bar', unit: 'cm³/cm³', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.5457, rmse: 8.3356, intercept: 8.5206, terms: [[-104.4033, 'SAVI'], [64.9, 'SI_2'], [-79.1454, 'SI_5'], [35.358, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  pH_e4: { name: 'pH del suelo', unit: '–', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.5385, rmse: 0.33, intercept: 10.2936, terms: [[7.0707, 'B1'], [7.0954, 'EVI'], [-4.5532, 'SI_3'], [0.1435, 'Indice_Fe2+']], cmap: 'rdylbu' },
  pH_e3: { name: 'pH del suelo', unit: '–', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.5369, rmse: 0.3305, intercept: 10.5843, terms: [[7.0297, 'B1'], [6.6826, 'EVI'], [-4.5948, 'SI_3']], cmap: 'rdylbu' },
  FC_e3: { name: 'Capacidad de campo 0,3 bar', unit: 'cm³/cm³', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.5118, rmse: 8.6415, intercept: 4.6429, terms: [[87.4436, 'B3'], [-62.0588, 'SI_5'], [18.7348, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  Pore_e4: { name: 'Porosidad total', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.5091, rmse: 4.2336, intercept: 34.4872, terms: [[30.4449, 'B6'], [-64.9797, 'EVI'], [-30.231, 'SI_5'], [21.7837, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  AW_e4: { name: 'Humedad aprovechable', unit: 'cm³/cm³', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.4967, rmse: 3.844, intercept: -24.7796, terms: [[-34.1002, 'B1'], [25.9383, 'B6'], [-56.8007, 'NDVI'], [26.6405, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  Cl_e3: { name: 'Cloruro Cl⁻', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.4736, rmse: 105.1093, intercept: -796.7315, terms: [[1206.9595, 'B6'], [-779.2403, 'SI_3'], [775.8587, 'Indice_SI_Nuevo']], cmap: 'magma' },
  Clay_e4: { name: 'Arcilla', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.4708, rmse: 2.717, intercept: 14.7391, terms: [[-26.1175, 'B3'], [26.3296, 'B6'], [-111.8464, 'NDTI'], [67.8656, 'EVI']], cmap: 'ylorbr' },
  Pore_e3: { name: 'Porosidad total', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.4705, rmse: 4.3967, intercept: 35.515, terms: [[-84.9095, 'B1'], [-46.6197, 'EVI'], [53.0564, 'SI_3']], cmap: 'ylgnbu' },
  PSI_e4: { name: 'Porcentaje sodio intercamb. (PSI)', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.4686, rmse: 7.3727, intercept: 106.4841, terms: [[-61.1481, 'B1'], [-377.1056, 'NDTI'], [20.5042, 'EVI'], [-26.3986, 'Indice_Fe2+']], cmap: 'plasma' },
  PSI_e3: { name: 'Porcentaje sodio intercamb. (PSI)', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.4651, rmse: 7.3963, intercept: 111.6207, terms: [[-61.7945, 'B1'], [-364.7113, 'NDTI'], [-28.9839, 'Indice_Fe2+']], cmap: 'plasma' },
  AW_e3: { name: 'Humedad aprovechable', unit: 'cm³/cm³', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.4582, rmse: 3.9884, intercept: -25.1885, terms: [[13.7723, 'B6'], [-100.7535, 'NDGI'], [20.2169, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  HCO3_e3: { name: 'Bicarbonato HCO₃⁻', unit: 'meq/L', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.4454, rmse: 4.0715, intercept: -27.4066, terms: [[56.7549, 'B6'], [-29.5244, 'SI_3'], [25.1643, 'Indice_SI_Nuevo']], cmap: 'viridis' },
  RAS_e4: { name: 'RAS', unit: '–', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.4139, rmse: 77.6318, intercept: 626.5847, terms: [[552.4169, 'B1'], [-844.369, 'B5'], [1107.6965, 'EVI'], [-258.3687, 'Indice_Fe2+']], cmap: 'viridis' },
  Clay_e3: { name: 'Arcilla', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.4116, rmse: 2.8651, intercept: 14.0398, terms: [[-14.2162, 'NDMI'], [-81.7946, 'NDTI'], [77.0337, 'EVI']], cmap: 'ylorbr' },
  RAS_e3: { name: 'RAS', unit: '–', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.3635, rmse: 80.8989, intercept: 523.5174, terms: [[-693.1448, 'B3'], [376.858, 'SI_5'], [-308.2181, 'Indice_Fe2+']], cmap: 'viridis' },
  OM_e4: { name: 'Materia orgánica', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.3389, rmse: 1.0506, intercept: -6.7031, terms: [[13.8139, 'B6'], [-10.9881, 'EVI'], [-7.0336, 'SI_3'], [6.6293, 'Indice_SI_Nuevo']], cmap: 'rdylgn' },
  CO3_e4: { name: 'Carbonato total', unit: '%', type: 'estacional', nvars: 4, n: 21, best: true, r2: 0.3209, rmse: 3.9116, intercept: 19.4998, terms: [[5.8781, 'B1'], [-82.6132, 'NDTI'], [87.6111, 'EVI'], [-12.3059, 'Indice_SI_Nuevo']], cmap: 'ylorbr' },
  CO3_e3: { name: 'Carbonato total', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.3179, rmse: 3.9202, intercept: 20.0542, terms: [[-95.6984, 'NDTI'], [86.6153, 'EVI'], [-10.9246, 'Indice_SI_Nuevo']], cmap: 'ylorbr' },
  OM_e3: { name: 'Materia orgánica', unit: '%', type: 'estacional', nvars: 3, n: 21, best: false, r2: 0.2662, rmse: 1.1068, intercept: -4.535, terms: [[11.2704, 'B6'], [-4.7367, 'SI_3'], [3.6958, 'Indice_SI_Nuevo']], cmap: 'rdylgn' },
  SO4_p4: { name: 'Sulfato SO₄²⁻', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.8421, rmse: 59.7439, intercept: -1931.5412, terms: [[1092.379, 'B5'], [-1043.0374, 'EVI'], [1376.171, 'Indice_Fe3+'], [396.4244, 'Indice_GVMI']], cmap: 'plasma' },
  SO4_p3: { name: 'Sulfato SO₄²⁻', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.8209, rmse: 63.6304, intercept: -2058.2327, terms: [[1130.8967, 'B4'], [1454.1105, 'Indice_Fe3+'], [376.7674, 'Indice_GVMI']], cmap: 'plasma' },
  CIC_p4: { name: 'Bases intercambiables (CIC)', unit: 'cmol(+)/kg', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.7891, rmse: 2.8275, intercept: -19.9653, terms: [[-65.5764, 'B3'], [97.2888, 'B6'], [-152.7117, 'NDGI'], [60.5605, 'Indice_GVMI']], cmap: 'viridis' },
  K_p4: { name: 'Potasio soluble K⁺', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.7859, rmse: 29.7121, intercept: -901.9684, terms: [[522.4587, 'B5'], [-190.4788, 'B7'], [-439.0397, 'EVI'], [696.0907, 'Indice_Fe3+']], cmap: 'plasma' },
  CE_p4: { name: 'Conductividad eléctrica', unit: 'dS/m', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.7736, rmse: 2.2261, intercept: -32.6995, terms: [[25.8073, 'B6'], [62.1961, 'NDTI'], [-35.0027, 'EVI'], [20.2978, 'Indice_SI_Nuevo']], cmap: 'inferno' },
  K_p3: { name: 'Potasio soluble K⁺', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.7704, rmse: 30.7706, intercept: -1169.3733, terms: [[637.1643, 'B3'], [-187.5557, 'B7'], [909.8989, 'Indice_Fe3+']], cmap: 'plasma' },
  Na_p4: { name: 'Sodio soluble Na⁺', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.7607, rmse: 91.1335, intercept: 1983.0118, terms: [[-1718.1843, 'B3'], [2403.8747, 'B6'], [-2086.8589, 'EVI'], [-1218.6456, 'Indice_Fe2+']], cmap: 'plasma' },
  Silt_p4: { name: 'Limo', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.753, rmse: 6.4913, intercept: 62.8887, terms: [[92.4073, 'B6'], [190.5372, 'NDTI'], [-113.4979, 'EVI'], [-54.4076, 'Indice_Fe2+']], cmap: 'ylorbr' },
  CIC_p3: { name: 'Bases intercambiables (CIC)', unit: 'cmol(+)/kg', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.7412, rmse: 3.1326, intercept: -29.9224, terms: [[37.1213, 'B6'], [74.8556, 'NDTI'], [17.9555, 'Indice_SI_Nuevo']], cmap: 'viridis' },
  CE_p3: { name: 'Conductividad eléctrica', unit: 'dS/m', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.7236, rmse: 2.4597, intercept: -23.8109, terms: [[30.5726, 'B4'], [69.3472, 'NDTI'], [9.1212, 'Indice_SI_Nuevo']], cmap: 'inferno' },
  Sand_p4: { name: 'Arena', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.714, rmse: 7.4791, intercept: -3.3033, terms: [[59.9674, 'B2'], [-136.7099, 'B6'], [72.7664, 'EVI'], [65.3967, 'Indice_Fe2+']], cmap: 'oranges' },
  Sand_p3: { name: 'Arena', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.6921, rmse: 7.7603, intercept: 24.5891, terms: [[35.2892, 'B1'], [-112.1261, 'B6'], [51.0042, 'Indice_Fe2+']], cmap: 'oranges' },
  Silt_p3: { name: 'Limo', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.6902, rmse: 7.2711, intercept: -12.7066, terms: [[93.5105, 'B4'], [256.7891, 'NDTI'], [-15.9388, 'Indice_Fe2+']], cmap: 'ylorbr' },
  B_p4: { name: 'Boro', unit: 'mg/kg', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.679, rmse: 29.0677, intercept: 151.5513, terms: [[-528.0157, 'B1'], [607.7967, 'B4'], [-220.619, 'NDGI'], [-123.8668, 'Indice_Fe2+']], cmap: 'inferno' },
  Na_p3: { name: 'Sodio soluble Na⁺', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.6777, rmse: 105.769, intercept: 1447.6475, terms: [[2097.0869, 'B6'], [-755.5431, 'SI_3'], [-963.1383, 'Indice_Fe2+']], cmap: 'plasma' },
  B_p3: { name: 'Boro', unit: 'mg/kg', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.6757, rmse: 29.2165, intercept: 129.3096, terms: [[-528.8957, 'B1'], [625.32, 'B4'], [-112.3423, 'Indice_Fe2+']], cmap: 'inferno' },
  Ca_p4: { name: 'Calcio soluble Ca²⁺', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.6491, rmse: 7.9355, intercept: -33.7204, terms: [[-144.325, 'B1'], [181.9625, 'B6'], [-243.4386, 'EVI'], [135.8913, 'Indice_GVMI']], cmap: 'plasma' },
  BD_p4: { name: 'Densidad aparente', unit: 'g/cm³', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5908, rmse: 0.1404, intercept: 2.1737, terms: [[-1.9656, 'B4'], [0.4584, 'B7'], [-2.9496, 'NDVI'], [7.6949, 'NDGI']], cmap: 'ylorbr' },
  WSA_p4: { name: 'Estabilidad de agregados (WSA)', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5823, rmse: 13.9448, intercept: -73.9001, terms: [[-213.9509, 'B6'], [151.2793, 'NDGI'], [118.0, 'SI_4'], [102.469, 'Indice_Fe2+']], cmap: 'rdylgn' },
  WP_p4: { name: 'Punto de marchitez 15 bar', unit: 'cm³/cm³', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5818, rmse: 4.6189, intercept: -10.2106, terms: [[-37.5916, 'B1'], [73.4541, 'B5'], [-24.9574, 'B7'], [-108.8219, 'NDGI']], cmap: 'ylgnbu' },
  WSA_p3: { name: 'Estabilidad de agregados (WSA)', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.577, rmse: 14.0338, intercept: -48.8743, terms: [[140.3297, 'B3'], [-190.0239, 'B6'], [87.9944, 'Indice_Fe2+']], cmap: 'rdylgn' },
  BD_p3: { name: 'Densidad aparente', unit: 'g/cm³', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.576, rmse: 0.143, intercept: 2.0738, terms: [[-1.4884, 'B5'], [-1.3892, 'NDVI'], [6.0591, 'NDGI']], cmap: 'ylorbr' },
  Clay_p4: { name: 'Arcilla', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5658, rmse: 2.4612, intercept: 17.1073, terms: [[-28.6806, 'B3'], [25.0609, 'B6'], [-122.3145, 'NDTI'], [63.2045, 'EVI']], cmap: 'ylorbr' },
  WP_p3: { name: 'Punto de marchitez 15 bar', unit: 'cm³/cm³', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.5608, rmse: 4.7332, intercept: -8.7235, terms: [[-77.399, 'B1'], [112.9961, 'B4'], [-29.3798, 'B7']], cmap: 'ylgnbu' },
  HCO3_p4: { name: 'Bicarbonato HCO₃⁻', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5532, rmse: 3.6544, intercept: 50.7717, terms: [[71.1754, 'B6'], [-149.8047, 'NDGI'], [-35.1407, 'SI_3'], [-31.5484, 'Indice_Fe2+']], cmap: 'viridis' },
  FC_p4: { name: 'Capacidad de campo 0,3 bar', unit: 'cm³/cm³', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5471, rmse: 8.3229, intercept: -14.7968, terms: [[-65.4582, 'B1'], [124.1908, 'B5'], [-43.5723, 'B7'], [-209.7562, 'NDGI']], cmap: 'ylgnbu' },
  Mg_p4: { name: 'Magnesio soluble Mg²⁺', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5254, rmse: 7.9099, intercept: -12.0208, terms: [[-112.1057, 'B1'], [171.8282, 'B4'], [-70.1857, 'B7'], [-79.8882, 'NDGI']], cmap: 'plasma' },
  FC_p3: { name: 'Capacidad de campo 0,3 bar', unit: 'cm³/cm³', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.5226, rmse: 8.5448, intercept: 10.4141, terms: [[-104.8359, 'B1'], [143.6991, 'B4'], [-16.8807, 'Indice_Fe2+']], cmap: 'ylgnbu' },
  pH_p4: { name: 'pH del suelo', unit: '–', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.5204, rmse: 0.3364, intercept: 10.7685, terms: [[6.1265, 'B1'], [-0.5429, 'NDMI'], [5.2341, 'EVI'], [-4.2869, 'SI_3']], cmap: 'rdylbu' },
  Mg_p3: { name: 'Magnesio soluble Mg²⁺', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.5138, rmse: 8.0055, intercept: -14.0126, terms: [[-107.4608, 'B1'], [169.5593, 'B4'], [-62.1294, 'B7']], cmap: 'plasma' },
  Clay_p3: { name: 'Arcilla', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.5132, rmse: 2.6061, intercept: 15.061, terms: [[-14.289, 'NDMI'], [-89.4212, 'NDTI'], [71.9952, 'EVI']], cmap: 'ylorbr' },
  pH_p3: { name: 'pH del suelo', unit: '–', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.5095, rmse: 0.3401, intercept: 10.6635, terms: [[4.4802, 'B1'], [-5.8879, 'B5'], [7.021, 'EVI']], cmap: 'rdylbu' },
  Cl_p4: { name: 'Cloruro Cl⁻', unit: 'meq/L', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.498, rmse: 102.6427, intercept: 1509.436, terms: [[1915.546, 'B6'], [-1810.8182, 'EVI'], [-1574.3196, 'SI_2'], [-880.4802, 'Indice_Fe2+']], cmap: 'magma' },
  Ca_p3: { name: 'Calcio soluble Ca²⁺', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.4834, rmse: 9.6289, intercept: -4.4854, terms: [[-140.0228, 'B1'], [163.9904, 'B5'], [-198.7862, 'EVI']], cmap: 'plasma' },
  AW_p4: { name: 'Humedad aprovechable', unit: 'cm³/cm³', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.4695, rmse: 3.9466, intercept: 7.5166, terms: [[-24.2136, 'B1'], [37.1716, 'B5'], [-103.9619, 'NDGI'], [-8.0266, 'Indice_Fe2+']], cmap: 'ylgnbu' },
  Pore_p4: { name: 'Porosidad total', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.4535, rmse: 4.4667, intercept: 24.764, terms: [[-40.7749, 'B1'], [54.3629, 'B6'], [-129.4687, 'NDGI'], [36.4053, 'Indice_GVMI']], cmap: 'ylgnbu' },
  AW_p3: { name: 'Humedad aprovechable', unit: 'cm³/cm³', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.4427, rmse: 4.0452, intercept: 5.6054, terms: [[-42.3816, 'B1'], [57.7958, 'B4'], [-6.9264, 'Indice_Fe2+']], cmap: 'ylgnbu' },
  Cl_p3: { name: 'Cloruro Cl⁻', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.4397, rmse: 108.4476, intercept: -761.3566, terms: [[1488.3383, 'B6'], [-837.4003, 'SI_3'], [693.4538, 'Indice_SI_Nuevo']], cmap: 'magma' },
  Pore_p3: { name: 'Porosidad total', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.4311, rmse: 4.5574, intercept: 28.3979, terms: [[-66.9173, 'B1'], [73.2544, 'B4'], [4.7666, 'Indice_SI_Nuevo']], cmap: 'ylgnbu' },
  HCO3_p3: { name: 'Bicarbonato HCO₃⁻', unit: 'meq/L', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.4137, rmse: 4.1862, intercept: 32.3311, terms: [[61.7727, 'B6'], [-24.5497, 'SI_3'], [-21.0321, 'Indice_Fe2+']], cmap: 'viridis' },
  CO3_p4: { name: 'Carbonato total', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.4127, rmse: 3.6374, intercept: 17.3208, terms: [[-22.9131, 'B7'], [-27.8803, 'NDMI'], [-125.5136, 'NDTI'], [81.5778, 'EVI']], cmap: 'ylorbr' },
  PSI_p4: { name: 'Porcentaje sodio intercamb. (PSI)', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.3921, rmse: 7.8851, intercept: -5.2256, terms: [[-44.2184, 'B1'], [110.5289, 'NDGI'], [85.8814, 'SI_5'], [-11.4415, 'Indice_Fe2+']], cmap: 'plasma' },
  PSI_p3: { name: 'Porcentaje sodio intercamb. (PSI)', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.3737, rmse: 8.0038, intercept: 83.323, terms: [[-25.9373, 'B3'], [-246.2721, 'NDTI'], [-19.9364, 'Indice_Fe2+']], cmap: 'plasma' },
  CO3_p3: { name: 'Carbonato total', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.3634, rmse: 3.7871, intercept: 12.7643, terms: [[-14.9135, 'NDMI'], [-160.4334, 'NDTI'], [95.3395, 'SAVI']], cmap: 'ylorbr' },
  RAS_p3: { name: 'RAS', unit: '–', type: 'puntual', nvars: 3, n: 21, best: true, r2: 0.3441, rmse: 82.1231, intercept: -19.4668, terms: [[902.6316, 'B1'], [-535.2304, 'B5'], [1704.1612, 'NDVI']], cmap: 'viridis' },
  RAS_p4: { name: 'RAS', unit: '–', type: 'puntual', nvars: 4, n: 21, best: false, r2: 0.3402, rmse: 82.366, intercept: 567.7081, terms: [[554.3821, 'B6'], [1603.0212, 'NDGI'], [-398.1719, 'SI_3'], [-266.5225, 'Indice_Fe2+']], cmap: 'viridis' },
  OM_p4: { name: 'Materia orgánica', unit: '%', type: 'puntual', nvars: 4, n: 21, best: true, r2: 0.3166, rmse: 1.0682, intercept: 6.3811, terms: [[12.5792, 'B6'], [-20.3076, 'NDGI'], [-4.9457, 'SI_3'], [-4.325, 'Indice_Fe2+']], cmap: 'rdylgn' },
  OM_p3: { name: 'Materia orgánica', unit: '%', type: 'puntual', nvars: 3, n: 21, best: false, r2: 0.2707, rmse: 1.1034, intercept: 3.8812, terms: [[11.3046, 'B6'], [-3.51, 'SI_3'], [-2.8994, 'Indice_Fe2+']], cmap: 'rdylgn' },
};

// Composiciones RGB
const COMPOSITES = {
  RGB_true:  { name: 'Color verdadero (B4-B3-B2)', bands: ['B4', 'B3', 'B2'] },
  RGB_false: { name: 'Falso color (B5-B4-B3)', bands: ['B5', 'B4', 'B3'] },
  RGB_swir:  { name: 'SWIR (B7-B6-B4)', bands: ['B7', 'B6', 'B4'] },
};

/* --------------------------- Puntos de muestreo ------------------------ */
// Coordenadas GPS exactas de terreno (campañas julio 2025 y mayo 2026)
const SAMPLE_POINTS = [
  { name: 'Collacagua-1', lat: -20.15067, lon: -68.84500, type: 'cal' },
  { name: 'Collacagua-2', lat: -20.16267, lon: -68.84400, type: 'cal' },
  { name: 'Norte-2', lat: -20.25250, lon: -68.85967, type: 'cal' },
  { name: 'Zona Norte', lat: -20.26583, lon: -68.86400, type: 'cal' },
  { name: 'Ermitaño', lat: -20.28300, lon: -68.89000, type: 'cal' },
  { name: 'Laguna-3', lat: -20.29633, lon: -68.88883, type: 'cal' },
  { name: 'Sur-2', lat: -20.30717, lon: -68.80267, type: 'cal' },
  { name: 'Zona Sur', lat: -20.33650, lon: -68.81583, type: 'cal' },
  { name: 'Ermitaño-2', lat: -20.26833, lon: -68.87833, type: 'new' },
  { name: 'Este-norte-1', lat: -20.27333, lon: -68.84000, type: 'new' },
  { name: 'Sur-este-2', lat: -20.29167, lon: -68.82000, type: 'new' },
  { name: 'Sur-este-1', lat: -20.30667, lon: -68.80333, type: 'new' },
  { name: 'Canales-1', lat: -20.31333, lon: -68.87500, type: 'new' },
  { name: 'Canales-3', lat: -20.32667, lon: -68.86000, type: 'new' },
  { name: 'Huasco Lípez', lat: -20.33667, lon: -68.83833, type: 'new' },
];

const OBSERVED_DATA = {
  'Norte-2': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.84, "CE": 2.09, "BD": 1.32, "Sand": 66, "Silt": 22, "Clay": 12, "FC": 14.5, "WP": 5.6, "AW": 9.0, "Pore": 45, "OM": 0.56, "CIC": 7.3, "PSI": 41.1, "B": 46.4, "RAS": 40, "Ca": 25.9, "Mg": 6.1, "K": 15.8, "Na": 160, "HCO3": 2.0, "SO4": 78, "Cl": 115, "CO3": 4.8, "WSA": 75.5},
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 9.67, "CE": 7.13, "BD": 1.38, "Sand": 77, "Silt": 12, "Clay": 11, "FC": 8.0, "WP": 3.8, "AW": 4.2, "Pore": 47, "OM": 0.43, "CIC": 13.2, "PSI": 32.1, "B": 48.4, "RAS": 67, "Ca": 27.8, "Mg": 11.3, "K": 19.7, "Na": 298, "HCO3": 2.2, "SO4": 181, "Cl": 195, "CO3": 6.5, "WSA": 79.0},
  ],
  'Zona Norte': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.86, "CE": 1.46, "BD": 1.37, "Sand": 79, "Silt": 7, "Clay": 14, "FC": 6.8, "WP": 3.5, "AW": 3.3, "Pore": 40, "OM": 1.3, "CIC": 7.1, "PSI": 35.2, "B": 58.7, "RAS": 89, "Ca": 5.2, "Mg": 0.5, "K": 11.9, "Na": 150, "HCO3": 7.8, "SO4": 93, "Cl": 65, "CO3": 8.5, "WSA": 69.4},
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 10.1, "CE": 1.89, "BD": 1.51, "Sand": 81, "Silt": 6, "Clay": 13, "FC": 7.7, "WP": 3.4, "AW": 4.3, "Pore": 43, "OM": 1.0, "CIC": 9.7, "PSI": 31.0, "B": 44.4, "RAS": 61, "Ca": 8.8, "Mg": 1.5, "K": 10.4, "Na": 138, "HCO3": 4.5, "SO4": 92, "Cl": 55, "CO3": 6.5, "WSA": 86.5},
  ],
  'Ermitaño-2': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 10.48, "CE": 4.18, "BD": 1.57, "Sand": 72, "Silt": 12, "Clay": 16, "FC": 8.5, "WP": 4.4, "AW": 4.1, "Pore": 40, "OM": 1.8, "CIC": 10.7, "PSI": 32.7, "B": 95.5, "RAS": 497, "Ca": 1.4, "Mg": 0.1, "K": 30.2, "Na": 430, "HCO3": 8.5, "SO4": 174, "Cl": 285, "CO3": 8.5, "WSA": 48.0},
  ],
  'Ermitaño': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 10.52, "CE": 2.32, "BD": 1.24, "Sand": 69, "Silt": 17, "Clay": 14, "FC": 11.0, "WP": 5.2, "AW": 5.9, "Pore": 43, "OM": 1.9, "CIC": 13.7, "PSI": 23.4, "B": 88.8, "RAS": 157, "Ca": 3.7, "Mg": 1.4, "K": 14.3, "Na": 251, "HCO3": 18.0, "SO4": 97, "Cl": 155, "CO3": 9.5, "WSA": 47.3},
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 10.16, "CE": 3.66, "BD": 1.48, "Sand": 66, "Silt": 15, "Clay": 19, "FC": 13.1, "WP": 5.6, "AW": 7.5, "Pore": 43, "OM": 1.7, "CIC": 14.5, "PSI": 37.2, "B": 42.9, "RAS": 215, "Ca": 3.5, "Mg": 1.2, "K": 14.9, "Na": 330, "HCO3": 7.0, "SO4": 59, "Cl": 285, "CO3": 13.5, "WSA": 22.9},
  ],
  'Laguna-3': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 10.67, "CE": 2.89, "BD": 0.88, "Sand": 71, "Silt": 13, "Clay": 16, "FC": 8.8, "WP": 4.2, "AW": 4.6, "Pore": 41, "OM": 1.1, "CIC": 12.6, "PSI": 42.9, "B": 81.7, "RAS": 178, "Ca": 2.8, "Mg": 0.4, "K": 12.1, "Na": 225, "HCO3": 12.0, "SO4": 132, "Cl": 95, "CO3": 13.0, "WSA": 27.4},
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 10.2, "CE": 2.99, "BD": 1.34, "Sand": 60, "Silt": 13, "Clay": 27, "FC": 13.4, "WP": 7.1, "AW": 6.3, "Pore": 48, "OM": 0.81, "CIC": 13.2, "PSI": 28.8, "B": 46.4, "RAS": 104, "Ca": 6.3, "Mg": 0.4, "K": 16.0, "Na": 190, "HCO3": 0.95, "SO4": 86, "Cl": 135, "CO3": 21.0, "WSA": 58.4},
  ],
  'Canales-1': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.45, "CE": 11.65, "BD": 0.95, "Sand": 47, "Silt": 38, "Clay": 15, "FC": 15.2, "WP": 8.2, "AW": 7.0, "Pore": 46, "OM": 1.0, "CIC": 21.0, "PSI": 16.2, "B": 93.9, "RAS": 104, "Ca": 13.3, "Mg": 8.9, "K": 165.0, "Na": 348, "HCO3": 7.2, "SO4": 404, "Cl": 115, "CO3": 3.9, "WSA": 65.5},
  ],
  'Canales-3': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.64, "CE": 10.58, "BD": 1.17, "Sand": 47, "Silt": 41, "Clay": 12, "FC": 20.6, "WP": 10.4, "AW": 10.2, "Pore": 51, "OM": 1.1, "CIC": 24.1, "PSI": 12.4, "B": 131.0, "RAS": 124, "Ca": 29.9, "Mg": 5.8, "K": 247.0, "Na": 526, "HCO3": 9.8, "SO4": 531, "Cl": 255, "CO3": 5.9, "WSA": 31.8},
  ],
  'Huasco Lípez': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.57, "CE": 6.7, "BD": 1.21, "Sand": 53, "Silt": 34, "Clay": 13, "FC": 21.4, "WP": 11.7, "AW": 9.7, "Pore": 51, "OM": 0.98, "CIC": 13.8, "PSI": 25.4, "B": 143.0, "RAS": 97, "Ca": 25.9, "Mg": 18.3, "K": 90.9, "Na": 455, "HCO3": 9.4, "SO4": 325, "Cl": 245, "CO3": 2.5, "WSA": 34.8},
  ],
  'Zona Sur': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 8.84, "CE": 8.87, "BD": 0.74, "Sand": 59, "Silt": 30, "Clay": 11, "FC": 45.6, "WP": 27.9, "AW": 17.7, "Pore": 57, "OM": 1.9, "CIC": 17.3, "PSI": 26.0, "B": 184.0, "RAS": 64, "Ca": 23.9, "Mg": 31.6, "K": 51.9, "Na": 336, "HCO3": 7.6, "SO4": 336, "Cl": 105, "CO3": 8.63, "WSA": 40.0},
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 9.36, "CE": 11.34, "BD": 1.17, "Sand": 65, "Silt": 22, "Clay": 13, "FC": 33.6, "WP": 19.2, "AW": 14.4, "Pore": 51, "OM": 1.0, "CIC": 16.3, "PSI": 34.2, "B": 131.0, "RAS": 56, "Ca": 25.7, "Mg": 30.7, "K": 114.0, "Na": 298, "HCO3": 4.8, "SO4": 321, "Cl": 171, "CO3": 3.5, "WSA": 43.9},
  ],
  'Sur-2': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 8.81, "CE": 12.11, "BD": 1.01, "Sand": 37, "Silt": 46, "Clay": 17, "FC": 48.6, "WP": 24.2, "AW": 24.4, "Pore": 64, "OM": 6.6, "CIC": 31.0, "PSI": 21.9, "B": 141.0, "RAS": 96, "Ca": 47.5, "Mg": 34.0, "K": 65.8, "Na": 615, "HCO3": 18.0, "SO4": 204, "Cl": 565, "CO3": 0.75, "WSA": 26.6},
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 9.51, "CE": 8.33, "BD": 1.28, "Sand": 58, "Silt": 29, "Clay": 13, "FC": 16.3, "WP": 8.8, "AW": 7.5, "Pore": 50, "OM": 0.9, "CIC": 18.3, "PSI": 28.0, "B": 81.1, "RAS": 102, "Ca": 26.4, "Mg": 4.8, "K": 90.6, "Na": 404, "HCO3": 6.0, "SO4": 398, "Cl": 135, "CO3": 5.7, "WSA": 49.8},
  ],
  'Sur-este-1': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.43, "CE": 17.58, "BD": 0.91, "Sand": 53, "Silt": 32, "Clay": 15, "FC": 27.1, "WP": 16.1, "AW": 11.0, "Pore": 57, "OM": 2.3, "CIC": 21.6, "PSI": 19.0, "B": 184.0, "RAS": 124, "Ca": 42.9, "Mg": 27.8, "K": 150.0, "Na": 735, "HCO3": 20.0, "SO4": 422, "Cl": 515, "CO3": 2.9, "WSA": 42.8},
  ],
  'Sur-este-2': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 9.31, "CE": 2.08, "BD": 1.37, "Sand": 73, "Silt": 13, "Clay": 14, "FC": 10.0, "WP": 4.5, "AW": 5.5, "Pore": 46, "OM": 0.84, "CIC": 9.9, "PSI": 21.2, "B": 38.3, "RAS": 21, "Ca": 20.9, "Mg": 2.0, "K": 21.4, "Na": 72, "HCO3": 2.6, "SO4": 91, "Cl": 25, "CO3": 9.5, "WSA": 65.4},
  ],
  'Este-norte-1': [
    {"date": "2025-07-17", "campaign": "Jul 2025", "pH": 10.06, "CE": 1.78, "BD": 1.43, "Sand": 85, "Silt": 4, "Clay": 11, "FC": 4.7, "WP": 2.0, "AW": 2.7, "Pore": 41, "OM": 0.59, "CIC": 7.0, "PSI": 28.6, "B": 63.6, "RAS": 57, "Ca": 10.5, "Mg": 1.3, "K": 16.1, "Na": 139, "HCO3": 3.1, "SO4": 73, "Cl": 85, "CO3": 4.6, "WSA": 68.9},
  ],
  'Collacagua-1': [
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 9.63, "CE": 0.39, "BD": 1.37, "Sand": 91, "Silt": 0, "Clay": 9, "FC": 4.1, "WP": 2.6, "AW": 1.5, "Pore": 48, "OM": 0.25, "CIC": 8.2, "PSI": 9.6, "B": 3.5, "RAS": 8, "Ca": 6.7, "Mg": 3.3, "K": 0.89, "Na": 17.9, "HCO3": 2.4, "SO4": 21, "Cl": 6.5, "CO3": 1.2, "WSA": 90.3},
  ],
  'Collacagua-2': [
    {"date": "2026-05-17", "campaign": "May 2026", "pH": 9.74, "CE": 0.13, "BD": 1.35, "Sand": 87, "Silt": 3, "Clay": 10, "FC": 5.1, "WP": 2.9, "AW": 2.2, "Pore": 49, "OM": 0.34, "CIC": 7.7, "PSI": 1.8, "B": 0.96, "RAS": 1.6, "Ca": 2.4, "Mg": 0.9, "K": 0.32, "Na": 2.1, "HCO3": 1.9, "SO4": 1.8, "Cl": 2.5, "CO3": 1.1, "WSA": 96.8},
  ],
};

// Extrae el código de propiedad (ej. 'BD_e4' -> 'BD') para buscar en OBSERVED_DATA
function modelPropCode(varKey) {
  return varKey.split('_')[0];
}

// Configuración por satélite soportado en Microsoft Planetary Computer
const SAT_CONFIG = {
  landsat: {
    label: 'Landsat 9/8 (30 m)',
    collection: 'landsat-c2-l2',
    assets: ['coastal', 'blue', 'green', 'red', 'nir08', 'swir16', 'swir22', 'qa_pixel'],
  },
  sentinel2: {
    label: 'Sentinel-2 L2A (10–20 m)',
    collection: 'sentinel-2-l2a',
    assets: ['B01', 'B02', 'B03', 'B04', 'B8A', 'B11', 'B12', 'SCL'],
  },
};

function getModelsForSat(sat) {
  return sat === 'sentinel2' && typeof MODELS_S2 !== 'undefined' ? MODELS_S2 : MODELS;
}

/* ----------------------------- Utilidades ------------------------------ */
function varInfo(key, sat = 'landsat') {
  const mMap = getModelsForSat(sat);
  if (mMap[key]) return { kind: 'model', ...mMap[key] };
  if (MODELS[key]) return { kind: 'model', ...MODELS[key] };
  if (BANDS[key]) return { kind: 'band', unit: 'reflectancia', cmap: 'greys', ...BANDS[key] };
  if (INDICES[key]) return { kind: 'index', unit: '', ...INDICES[key] };
  if (COMPOSITES[key]) return { kind: 'rgb', ...COMPOSITES[key] };
  return null;
}

function modelEquation(m, html = true) {
  const name = v => (INDICES[v] ? INDICES[v].name : v);
  let s = m.intercept.toFixed(2).replace('.', ',');
  for (const [c, v] of m.terms) {
    const sign = c < 0 ? ' − ' : ' + ';
    const coef = Math.abs(c).toFixed(2).replace('.', ',');
    s += sign + coef + (html ? '·<b>' + name(v) + '</b>' : '·' + name(v));
  }
  return s;
}

// Evalúa un modelo sobre un objeto de variables (o bandas)
function evalModel(m, getter) {
  let y = m.intercept;
  for (const [c, v] of m.terms) y += c * getter(v);
  if (!isFinite(y)) return NaN;
  y = Math.max(0, y);
  if (m.unit === '%') y = Math.min(100, y);
  return y;
}

// Valor de banda o índice desde bandas escalares
function bandOrIndex(key, b) {
  if (BANDS[key]) return b[key];
  if (INDICES[key]) return INDICES[key].fn(b);
  return NaN;
}
