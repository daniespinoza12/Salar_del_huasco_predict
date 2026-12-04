<p align="center">
  <img src="img/altiplano-wetlands-logo.png" alt="Altiplano Wetlands · ATE 230006" width="130" />
</p>

# Salar del Huasco · Visor satelital de propiedades biofísicas del suelo

Aplicación web interactiva (escritorio y móvil) para visualizar y predecir **propiedades biofísicas superficiales del suelo (0–5 cm)**, **índices espectrales** y **bandas de reflectancia** en el **Salar del Huasco** y el **Sector Collacagua** (Región de Tarapacá, Chile).

Basado en la investigación *"Caracterización satelital de las propiedades biofísicas del suelo en el Salar del Huasco, Región de Tarapacá, Chile"* (**Espinoza, Giraldo, Bonacic & Suárez, 2026**, IPre UC) y en los datos de terreno 2024–2026 del proyecto **Altiplano Wetlands (ATE 230006)**.

---

## Cómo visualizar la página web (paso a paso)

La aplicación es 100 % estática (HTML, CSS y JavaScript puro): consulta las imágenes satelitales directamente en el navegador mediante [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/), sin necesidad de instalar librerías, bases de datos ni claves API.

> **Importante:** No abras `index.html` con doble clic (`file://`), ya que los navegadores bloquean la carga de los polígonos GeoJSON locales (`data/*.geojson`) por seguridad (CORS). Usa cualquiera de las dos opciones siguientes.

### Opción 1 — Ejecutarla en tu computador (recomendado para desarrollo)

1. **Clonar o descargar el repositorio:**
   ```bash
   git clone https://github.com/daniespinoza12/Salar_del_huasco_predict.git
   cd Salar_del_huasco_predict
   ```
   *(Si prefieres no usar Git, haz clic en el botón verde **Code → Download ZIP** en GitHub y descomprime la carpeta.)*

2. **Iniciar un servidor web local** dentro de la carpeta del proyecto (elige la opción que tengas instalada):
   - **Con Python 3 (Windows / macOS / Linux):**
     ```bash
     python -m http.server 8080
     ```
     *(En Windows, si `python` no funciona, prueba `py -m http.server 8080`.)*
   - **Con Node.js:**
     ```bash
     npx serve -l 8080 .
     ```
   - **Con Visual Studio Code:**
     Instala la extensión **Live Server**, haz clic derecho sobre `index.html` y selecciona **Open with Live Server**.

3. **Abrir la aplicación en tu navegador:**
   Ingresa a:
   ```text
   http://localhost:8080
   ```

4. **Generar tu primer mapa:**
   - Selecciona el satélite (**Landsat 9/8** o **Sentinel-2 L2A**), el modo (**Escena puntual** o **Promedio estacional**) y la fecha o trimestre.
   - Elige una **Propiedad del suelo**, **Índice espectral**, **Banda** o **RGB**.
   - Presiona **Generar mapa** y haz clic en cualquier píxel para inspeccionar sus valores.

---

### Opción 2 — Publicarla en línea gratis con GitHub Pages

Puedes compartir la página con cualquier persona mediante un enlace web sin usar servidor local:

1. Entra al repositorio en GitHub: `https://github.com/daniespinoza12/Salar_del_huasco_predict`
2. Ve a **Settings → Pages**.
3. En **Build and deployment**, selecciona:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` y carpeta `/ (root)`
4. Haz clic en **Save**. En ~1 minuto quedará publicada en:
   ```text
   https://daniespinoza12.github.io/Salar_del_huasco_predict/
   ```

---

## Acerca del proyecto

### Contexto científico
Los salares y humedales altoandinos del norte de Chile albergan ecosistemas únicos altamente vulnerables al cambio climático y a las presiones hídricas asociadas a la transición energética y la extracción de litio. Dado que el muestreo en terreno en altura (~4.160 m s. n. m.) es costoso y lento, esta plataforma integra **mediciones de laboratorio in situ** con **teledetección multiespectral** para monitorear el estado superficial del suelo de forma continua y escalable.

### Metodología de modelación (Figura 4 del informe)
- **Base de calibración:** $n = 21$ observaciones superficiales (0–5 cm) correspondientes a **13 sitios** muestreados en julio de 2025 y **8 sitios** en mayo de 2026 (15 ubicaciones georreferenciadas en Salar del Huasco y Collacagua).
- **Optimización automática:** Para cada una de las **24 propiedades del suelo** (19 propiedades principales del informe + 5 propiedades complementarias `[Extra]`: Boro, PSI, WSA, Porosidad total y pH), se minimiza el **RMSE** mediante regresión lineal múltiple con 3 y 4 variables predictoras (bandas B1–B7 y 19 índices espectrales).
- **Control de multicolinealidad:**
  - Agrupamiento jerárquico *complete linkage* con distancia de correlación $1 - |r| < 0{,}30$ (a lo sumo un predictor por clúster espectral independiente).
  - Restricción $\text{VIF} \le 5{,}0$ para todos los predictores seleccionados.
- **Sensores soportados:**
  - **Landsat 9 / 8 Colección 2 Nivel 2** (30 m, reflectancia superficial).
  - **Sentinel-2 L2A** (10–20 m, mosaico `19KET`, órbita relativa `R096` con cobertura completa de Salar del Huasco y Collacagua).

### Funcionalidades principales de la web
- **Mapa interactivo dual:** Visualización simultánea del **Salar del Huasco** y **Sector Collacagua** (o individual / vista actual), con máscaras de agua (`NDWI > 0`) y límites vectoriales del **Salar** y la **Cuenca del Huasco** (GeoJSON).
- **Cuadro explicativo en lenguaje simple (`¿Qué significa [variable]?`):** Tarjeta flotante plegable sobre el mapa que explica cada propiedad, índice o banda para usuarios no especialistas e incluye su interpretación espacial según el informe.
- **Validación del modelo:** Gráfico interactivo *Observado vs. Predicho* (campañas julio 2025 y mayo 2026, línea 1:1, ajuste lineal, $R^2$ y RMSE) descargable en PNG.
- **Explorador de modelos, clústeres y correlaciones (`Modelos e índices`):** Tabla filtrable (★ mejores modelos, $R^2 \ge 0{,}60$, solo informe, 3 o 4 variables), grafo de red de clústeres espectrales y matriz triangular de correlación de Pearson ($r$).
- **Optimizador en vivo (`⚙ Optimizador Fig. 4`):** Recalcula en el navegador el modelo óptimo personalizando el número de predictores, umbral de clúster y $\text{VIF}_{\text{máx}}$, y lo aplica al mapa en un clic.
- **Series temporales (`📈 Serie temporal`):** Evolución temporal en cualquier punto o sitio de muestreo, superponiendo las mediciones reales de laboratorio (`◆`) y con exportación a CSV.
- **Guía integrada (`i`):** Explicación paso a paso de cómo funciona cada sección del visor.
- **Exportación de datos:** Descarga de mapas en **PNG**, ráster **GeoTIFF Float32 (`EPSG:4326`)** y tablas **CSV** (puntos de muestreo y series temporales).

---

## Estructura del repositorio

```text
Salar_del_huasco_predict/
├── index.html                        # Estructura principal de la aplicación y modales
├── css/
│   └── styles.css                    # Estilos responsivos (escritorio y móvil)
├── js/
│   ├── config.js                     # Dominios, 15 sitios de muestreo, 19 índices y modelos Landsat 9
│   ├── cal_data.js                   # Datos de calibración (n = 21) y modelos Sentinel-2 L2A
│   ├── colormaps.js                  # Paletas de color científicas
│   ├── explanations.js               # Explicaciones simples e interpretaciones del informe
│   ├── optimizer.js                  # Optimizador automático Figura 4 (clústeres + VIF + OLS)
│   └── app.js                        # Lógica del mapa, STAC/COG, gráficos, series y exportación
├── data/
│   ├── salar_huasco.geojson          # Límite del Salar del Huasco (WGS84)
│   └── cuenca_salar_huasco.geojson   # Límite de la Cuenca del Salar del Huasco (WGS84)
├── img/
│   └── altiplano-wetlands-logo.png   # Logo Altiplano Wetlands (ATE 230006)
├── .gitignore
└── README.md
```

---

## Autores y agradecimientos

- **Autores:** Daniel Antonio Espinoza Manríquez, Carolina Victoria Giraldo Olmos, Pedro Ignacio Bonacic Vera y Francisco Suárez Poch (2026) — Departamento de Ingeniería Hidráulica y Ambiental (DIHA), Pontificia Universidad Católica de Chile / Universidad Alberto Hurtado.
- **Financiamiento y apoyo:**
  - **Vicerrectoría de Investigación y Postgrado UC** y **Plan Estratégico UC 2026–2030**, convocatoria *Proyectos Avanza UC 2026* (*"Biophysical characterization of extreme environments using remote sensing: towards a sustainable hydro ecological assessment of high-Andean salt flats under climate change and the green-energy transition driven by lithium extraction activities"*).
  - **Escuela de Ingeniería UC**, por el apoyo a Daniel Espinoza mediante el programa *«Camina a la academia»*.
  - Proyecto **Altiplano Wetlands (ATE 230006)**, por los datos y caracterizaciones de terreno 2024–2026.
- **Datos satelitales:** USGS Landsat Colección 2 Nivel 2 y ESA Sentinel-2 L2A provistos vía [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/).
