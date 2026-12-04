/* =========================================================================
   Explicaciones en lenguaje sencillo + interpretación en el Salar del Huasco
   para cada propiedad biofísica, índice espectral, banda y composición RGB.
   ========================================================================= */

const EXPLANATIONS = {
  // ---------------- 24 Propiedades biofísicas ----------------
  BD: {
    simple: 'Mide qué tan compacto o pesado es el suelo (masa por unidad de volumen, en g/cm³). Valores altos indican suelos compactos o arenosos; valores bajos indican suelos más porosos, húmedos o ricos en materia orgánica.',
    huasco: 'En el Salar del Huasco, los valores más altos (~1,3–1,5 g/cm³) aparecen en la zona norte (Norte-2, Zona Norte) y en el valle arenoso de Collacagua. Los valores más bajos (~0,7–1,1 g/cm³) se concentran en la zona sur y bordes húmedos con suelos finos y mayor vegetación.',
  },
  RAS: {
    simple: 'Relación de Adsorción de Sodio. Indica cuánto sodio hay respecto del calcio y magnesio en el agua del suelo. Sobre 9–15 favorece la formación de costras salinas y clasifica el suelo como sódico.',
    huasco: 'Según el informe, el RAS es bajo en la zona norte y en Collacagua (suelos arenosos y secos), y alcanza sus valores más altos (>150) cerca de la laguna y bordes húmedos (Ermitaño y Laguna-3), donde la evaporación concentra sales sódicas.',
  },
  WP: {
    simple: 'Punto de marchitez permanente (15 bar). Es la humedad mínima que queda retenida tan fuerte en los poros finos del suelo que las raíces ya no pueden extraerla.',
    huasco: 'El salar se divide en dos grandes zonas: valores bajos (1–5 cm³/cm³) en la zona norte arenosa que retiene poca agua, y valores altos (hasta ~28 cm³/cm³) en la zona sur (Zona Sur, Sur-2) y bordes de la laguna, con suelos más finos y mayor materia orgánica.',
  },
  FC: {
    simple: 'Capacidad de campo (0,3 bar). Es la cantidad máxima de agua que el suelo puede retener después de que el exceso drena por gravedad.',
    huasco: 'Presenta una correlación muy alta (r = 0,99) con el punto de marchitez: es baja en suelos arenosos del norte y Collacagua, y alta en los sectores finos y húmedos del sur del salar.',
  },
  AW: {
    simple: 'Humedad aprovechable (Capacidad de campo menos Punto de marchitez). Representa el agua realmente disponible para que las plantas la absorban.',
    huasco: 'Alcanza los mayores valores en los bordes vegetados y la zona sur del salar (bofedales y suelos limosos), y los mínimos en los sectores arenosos y secos de la zona norte y Collacagua.',
  },
  CE: {
    simple: 'Conductividad eléctrica (dS/m). Es el indicador principal de cuántas sales solubles tiene el suelo: a mayor valor, mayor salinidad.',
    huasco: 'En el informe se observa una marcada diferencia espacial: baja salinidad en Collacagua y la zona norte arenosa (~0,5–3,6 dS/m) y alta salinidad (~6,5–12+ dS/m) en la zona sur y bordes del cuerpo de agua, con aumento tras el verano altiplánico.',
  },
  SO4: {
    simple: 'Sulfato soluble (meq/L). Es uno de los principales aniones que forman las costras y sales evaporíticas de los salares andinos.',
    huasco: 'Los valores más altos se concentran en el sur del salar (Zona Sur, Sur-2, Canales) y bordes de la laguna, mientras que en Collacagua y el norte los niveles son mucho menores por el aporte de agua dulce y menor evaporación.',
  },
  K: {
    simple: 'Potasio soluble (meq/L). Es un catión salino abundante en salares altoandinos y un nutriente clave para la vegetación.',
    huasco: 'Se comporta en bloque junto con la conductividad eléctrica, el sulfato y el magnesio (r promedio = 0,88): bajo en el valle de Collacagua y la zona norte, y muy elevado en la zona sur y sectores salinos del salar.',
  },
  Mg: {
    simple: 'Magnesio soluble (meq/L). Catión presente en las sales disueltas del salar que influye en la salinidad y estructura del suelo.',
    huasco: 'Sigue el mismo patrón salino del informe: concentraciones muy bajas en Collacagua y el norte arenoso, y máximas en la zona sur del salar (Zona Sur y Sur-2).',
  },
  Na: {
    simple: 'Sodio soluble (meq/L). Es el catión dominante en las salmueras y costras salinas del salar; valores sobre 50 meq/L se consideran muy altos.',
    huasco: 'Alcanza concentraciones muy altas en el interior y borde sur-oriental del salar (Sur-2, Sur-este-1, Canales) y mínimas en Collacagua.',
  },
  Ca: {
    simple: 'Calcio soluble (meq/L). Catión que participa en la formación de yeso y carbonatos del suelo y ayuda a equilibrar el efecto del sodio.',
    huasco: 'Se correlaciona positivamente con la conductividad eléctrica y el contenido de limo; es mayor en el sector sur y sur-este del salar.',
  },
  Cl: {
    simple: 'Cloruro soluble (meq/L). Anión típico de la sal común (halita); valores sobre 30 meq/L se consideran muy altos.',
    huasco: 'Se acumula fuertemente en las zonas de intensa evaporación del salar (Sur-2, Sur-este-1, Ermitaño) y es casi nulo en el valle de Collacagua.',
  },
  HCO3: {
    simple: 'Bicarbonato soluble (meq/L). Anión ligado a la alcalinidad del agua del suelo; valores sobre 15 meq/L se consideran muy altos.',
    huasco: 'Suele ser mayor en los bordes húmedos y bofedales (Ermitaño, Sur-2, Sur-este-1) y bajo en las arenas secas de Norte-2 y Collacagua.',
  },
  CIC: {
    simple: 'Bases intercambiables / Capacidad de Intercambio Catiónico (cmol(+)/kg). Mide la capacidad del suelo para retener cationes (Ca, Mg, K, Na); sobre 15 se considera muy alta.',
    huasco: 'Correlaciona fuertemente con la materia orgánica, el limo y la retención hídrica: es baja en suelos arenosos (norte y Collacagua) y alta en el sur y bordes húmedos.',
  },
  Sand: {
    simple: 'Porcentaje de arena (%). Partículas gruesas del suelo; a mayor arena, el agua drena más rápido y el suelo retiene menos humedad y sales.',
    huasco: 'En el informe, la arena presenta correlación negativa con el 94 % de las demás propiedades: domina en Collacagua (~87–91 %) y la zona norte (~77–85 %), disminuyendo hacia el sur y bordes del salar.',
  },
  Silt: {
    simple: 'Porcentaje de limo (%). Partículas de tamaño intermedio que ayudan a retener humedad y nutrientes.',
    huasco: 'Es escaso en Collacagua (0–3 %) y la zona norte, y aumenta notablemente en el sur y bordes húmedos del salar (Canales, Sur-2, Zona Sur).',
  },
  Clay: {
    simple: 'Porcentaje de arcilla (%). Partículas muy finas del suelo con alta capacidad de retención de agua e iones.',
    huasco: 'Según el informe, es la fracción menos abundante en la cuenca (generalmente 9–19 %, algo mayor en Laguna-3) y muestra menor variación espacial que la arena y el limo.',
  },
  OM: {
    simple: 'Materia orgánica (%). Restos vegetales y biológicos del suelo; ayuda a retener agua y contrarrestar los efectos negativos del sodio.',
    huasco: 'Es muy baja (<1 %) en Collacagua y las arenas secas del norte, y aumenta en los parches vegetados y bordes húmedos (Ermitaño, Sur-2, Zona Sur).',
  },
  CO3: {
    simple: 'Carbonato total (%). Minerales como calcita y dolomita frecuentes en suelos áridos y alcalinos.',
    huasco: 'Presenta valores mayores en los sectores occidentales cercanos a la laguna (Laguna-3 y Ermitaño) y muy bajos en Collacagua.',
  },
  pH: {
    simple: 'Mide la acidez o alcalinidad del suelo (neutro ≈ 7; sobre 8,5 es fuertemente alcalino).',
    huasco: 'Todos los suelos del Salar del Huasco son fuertemente alcalinos (pH ~8,8–10,7), alcanzando los valores más altos en el borde occidental (Laguna-3 y Ermitaño).',
  },
  Pore: {
    simple: 'Porosidad total (%). Proporción del volumen del suelo ocupada por poros de aire y agua (suma de microporos y macroporos).',
    huasco: 'Suele ser mayor en los suelos menos densos y más húmedos del sector sur del salar (Sur-2, Zona Sur, Sur-este-1).',
  },
  WSA: {
    simple: 'Estabilidad de agregados en agua (%). Indica qué tan bien resisten los terrones del suelo sin deshacerse al mojarse (100 % = muy estable; <50 % = baja estabilidad).',
    huasco: 'Es muy alta en Collacagua y la zona norte arenosa (75–97 %) y disminuye en sectores salino-sódicos del salar (Laguna-3, Sur-2, Canales-3).',
  },
  PSI: {
    simple: 'Porcentaje de Sodio Intercambiable (%). Mide qué proporción de la capacidad de intercambio del suelo está ocupada por sodio.',
    huasco: 'Es muy bajo en Collacagua (2–10 %) y alto (20–43 %) en gran parte del entorno del salar por la fuerte presencia de sodio.',
  },
  B: {
    simple: 'Boro disponible (mg/kg). Micronutriente que sobre 4 mg/kg se considera muy alto o excesivo para la mayoría de las plantas.',
    huasco: 'En el Salar del Huasco los niveles son naturalmente muy elevados (40–184 mg/kg en el salar frente a 1–3,5 mg/kg en Collacagua), propios de salares volcánicos andinos.',
  },

  // ---------------- 19 Índices espectrales ----------------
  NDVI: {
    simple: 'Índice de Vegetación de Diferencia Normalizada. Valores cercanos a 0 o negativos indican suelo desnudo, sal o agua; valores positivos más altos muestran vegetación activa.',
    huasco: 'Permite distinguir claramente los bofedales y bordes vegetados (como Ermitaño y Zona Sur) frente a las extensas costras salinas y laderas áridas.',
  },
  GNDVI: {
    simple: 'Similar al NDVI, pero usa la banda Verde en vez de la Roja; es muy sensible a la clorofila y al vigor de la vegetación.',
    huasco: 'En el informe integra el clúster de vegetación y ayuda a diferenciar suelos con cobertura vegetal (mayor retención hídrica) de suelos desnudos.',
  },
  NDWI: {
    simple: 'Índice de Agua de Diferencia Normalizada (McFeeters). Los valores mayores a 0 resaltan cuerpos de agua libre.',
    huasco: 'En el informe se utiliza directamente como máscara de agua (NDWI > 0) para excluir las lagunas del salar donde no aplican las propiedades del suelo.',
  },
  NDMI: {
    simple: 'Índice de Humedad (NIR–SWIR1). Valores más altos indican mayor humedad superficial en la vegetación y el suelo.',
    huasco: 'Pertenece al clúster independiente de humedad/salinidad y permite seguir los cambios estacionales de humedad alrededor de la laguna.',
  },
  NDTI: {
    simple: 'Índice de turbidez (Rojo–Verde). Se utiliza para estimar turbidez en aguas interiores y contrastes de tonalidad en suelos.',
    huasco: 'Aporta información independiente al brillo visible y ayuda a separar suelos más finos o húmedos.',
  },
  NDGI: {
    simple: 'Índice de verdor normalizado que maximiza el contraste entre la vegetación y el fondo del suelo reduciendo el efecto de la nieve o costras claras.',
    huasco: 'Es uno de los predictores clave del informe para densidad aparente, punto de marchitez y capacidad de campo, especialmente sensible a los cambios de vegetación en verano.',
  },
  SAVI: {
    simple: 'Versión del NDVI ajustada para zonas áridas con poca vegetación (factor L = 0,5), reduciendo la interferencia del brillo del suelo.',
    huasco: 'En el informe penaliza el contraste vegetal en las ecuaciones salinas (CE, sulfato, potasio y magnesio), diferenciando zonas con aporte de agua dulce de las costras salinas.',
  },
  EVI: {
    simple: 'Índice de Vegetación Mejorado. Corrige efectos atmosféricos y responde mejor a cambios de densidad foliar.',
    huasco: 'Se agrupa fuertemente con NDVI y SAVI (r > 0,94) identificando los parches de vegetación ribereña del salar.',
  },
  SI_1: {
    simple: 'Índice de salinidad basado en el brillo conjunto de las bandas Azul y Roja. Valores altos se asocian a superficies claras y costras salinas.',
    huasco: 'Pertenece al clúster de brillo superficial del salar, muy correlacionado con las reflectancias sin normalizar.',
  },
  SI_2: {
    simple: 'Índice de salinidad y sodicidad (Verde × Rojo). Resalta costras salinas brillantes en superficie.',
    huasco: 'Se asocia al brillo superficial del salar y participa en la diferenciación de suelos salinos frente a laderas oscuras.',
  },
  SI_3: {
    simple: 'Detecta el brillo total del suelo en Verde, Rojo e Infrarrojo Cercano (NIR).',
    huasco: 'Valores altos destacan la costra blanca del salar y suelos muy reflectantes.',
  },
  SI_4: {
    simple: 'Mide el brillo visible del suelo combinando las bandas Verde y Roja.',
    huasco: 'Muy correlacionado con SI_1, SI_2 y SI_3 (r > 0,95); caracteriza el albedo superficial del salar.',
  },
  SI_5: {
    simple: 'Razón Azul / Rojo. Diferencia superficies con alto brillo azulado (sales o arenas claras) de suelos más rojizos.',
    huasco: 'En el informe actúa en sentido inverso en varias ecuaciones salinas e hídricas, separando arenas claras de suelos finos y salinos.',
  },
  NDSI: {
    simple: 'Índice de Salinidad de Diferencia Normalizada (opuesto en signo al NDVI). Valores altos reflejan suelo desnudo o salino sin vegetación.',
    huasco: 'A diferencia de SI_1–SI_4, al estar normalizado se correlaciona de forma inversa con los índices de vegetación (r ≈ −1 con NDVI).',
  },
  Indice_SI_Nuevo: {
    simple: 'Razón SWIR1 / SWIR2 (B6 / B7). Aísla píxeles con mayor presencia de arcillas, humedad o sales respecto del resto del terreno.',
    huasco: 'Es uno de los predictores más importantes del bloque salino del informe (CE, sulfato, potasio y magnesio), con aporte positivo en zonas salinas.',
  },
  'Indice_Fe2+': {
    simple: 'Identifica minerales con hierro ferroso en suelos muy secos como gravas y arenas.',
    huasco: 'Ayuda a caracterizar las superficies arenosas y rojizas (norte del salar y Collacagua) frente a zonas húmedas y salinas.',
  },
  'Indice_Fe3+': {
    simple: 'Razón Rojo / Verde (B4 / B3). Sensible a óxidos de hierro férrico (tonos rojizos y ocres del suelo).',
    huasco: 'En el informe se relaciona con la mineralogía y textura fina/gruesa, contribuyendo a modelar densidad aparente y propiedades químicas.',
  },
  Indice_Simple: {
    simple: 'Razón SWIR1 / NIR (B6 / B5). Contrasta la reflectancia de suelos minerales secos con superficies húmedas o vegetadas.',
    huasco: 'Participa en el bloque hídrico del informe (punto de marchitez y capacidad de campo) diferenciando arenas de suelos limosos.',
  },
  Indice_GVMI: {
    simple: 'Índice Global de Humedad de Vegetación (NIR–SWIR2). Estima el contenido de agua superficial en plantas y suelo.',
    huasco: 'Forma parte del clúster independiente de humedad y aporta información clave para distinguir superficies húmedas con y sin vegetación.',
  },

  // ---------------- 7 Bandas satelitales ----------------
  B1: {
    simple: 'Banda 1 – Aerosol costero (azul muy profundo). Sensible a partículas atmosféricas, aguas someras y brillo de superficies muy claras.',
    huasco: 'Refleja fuertemente el brillo superficial de la costra salina y las arenas claras de la cuenca.',
  },
  B2: {
    simple: 'Banda 2 – Azul visible. Sensible a la reflectancia de suelos claros, sales superficiales y sedimentos en agua.',
    huasco: 'En el informe es un predictor clave del bloque hídrico y penaliza superficies claras de alto brillo como las arenas.',
  },
  B3: {
    simple: 'Banda 3 – Verde visible. Captura el pico de reflectancia de la vegetación sana y la claridad del suelo.',
    huasco: 'Se usa junto con el NIR para calcular el NDWI (máscara de agua) y el GNDVI (clorofila).',
  },
  B4: {
    simple: 'Banda 4 – Rojo visible. La vegetación absorbe fuertemente esta banda, mientras que los suelos desnudos y arenas la reflejan.',
    huasco: 'Permite distinguir suelos arenosos y rojizos de zonas vegetadas y entra en el cálculo del NDVI, SAVI y EVI.',
  },
  B5: {
    simple: 'Banda 5 – Infrarrojo cercano (NIR). La vegetación sana refleja muy intensamente el NIR, mientras que el agua lo absorbe casi por completo.',
    huasco: 'Fundamental para separar las lagunas del salar (oscuro en NIR), los bofedales (brillante en NIR) y la costra salina.',
  },
  B6: {
    simple: 'Banda 6 – Infrarrojo de onda corta 1 (SWIR 1). Muy sensible a la humedad del suelo y a la presencia de sales y minerales.',
    huasco: 'En el informe es una de las bandas más influyentes: responde a la humedad superficial y a la evaporación que controla la salinidad y el RAS.',
  },
  B7: {
    simple: 'Banda 7 – Infrarrojo de onda corta 2 (SWIR 2). Sensible a arcillas, carbonatos, sales evaporíticas y suelos secos.',
    huasco: 'Junto con B6 forma un clúster independiente del brillo visible, clave para identificar zonas salinas y minerales del salar.',
  },

  // ---------------- Composiciones RGB ----------------
  RGB_true: {
    simple: 'Imagen en color natural (Rojo–Verde–Azul), tal como vería el ojo humano el Salar del Huasco desde el espacio.',
    huasco: 'Permite reconocer a simple vista la costra blanca del salar, las lagunas oscuras, los bofedales verdosos y el valle de Collacagua al norte.',
  },
  RGB_false: {
    simple: 'Falso color infrarrojo (NIR–Rojo–Verde). La vegetación activa se destaca en tonos rojos intensos y el agua en tonos oscuros/negros.',
    huasco: 'Resalta de inmediato los bofedales húmedos de Ermitaño, Laguna-3 y Zona Sur frente a las zonas áridas sin vegetación.',
  },
  RGB_swir: {
    simple: 'Composición en infrarrojo de onda corta (SWIR2–SWIR1–Rojo). Resalta diferencias de humedad del suelo, sales y geología.',
    huasco: 'Ayuda a diferenciar costras salinas húmedas, suelos arenosos secos y afloramientos rocosos en las laderas de la cuenca.',
  },
};

function getExplanation(varKey) {
  if (EXPLANATIONS[varKey]) return EXPLANATIONS[varKey];
  const code = modelPropCode(varKey);
  if (EXPLANATIONS[code]) return EXPLANATIONS[code];
  return null;
}
