# Menta ERP Cuba — Proyecto Android 100% Offline (Capacitor)

Este proyecto empaqueta **Menta ERP Cuba** como una aplicación Android nativa (`.apk`) que funciona **sin internet, sin servidor y sin PC**.

Ya incluye precargada la base de datos de prueba saludable **Mercado Central Habana 2026** (`www/js/seed_data.js`), con el año completo en ganancias, inventario, ventas, compras, gastos, **7 trabajadores en nómina** (pagos mensual, quincenal, semanal y diario), **132 pagos de nómina** vinculados a gastos y **3 escenarios guardados de Declaración Jurada**.

---

## Opción A — Generar el `.apk` GRATIS en GitHub Actions (sin instalar nada en tu PC)

1. Crea un repositorio nuevo en GitHub (puede ser **privado** o público).
2. Sube **todo el contenido** de esta carpeta (incluyendo la carpeta oculta `.github/`).
3. Entra a la pestaña **Actions** del repositorio.
4. Verás ejecutarse el flujo **Build Android APK** (o ejecútalo manualmente con **Run workflow**).
5. Al terminar (~3–5 minutos), abre la ejecución y descarga el artefacto **`menta-erp-cuba-debug-apk`**.
6. Descomprime el archivo, pasa `app-debug.apk` (o `Menta-ERP-Cuba-debug.apk`) al teléfono Android e instálalo (activa *"Instalar aplicaciones desconocidas"* si Android lo solicita).

---

## Opción B — Compilar localmente con Android Studio

Requisitos: **Node.js 18+**, **Java 17 (JDK)** y **Android Studio** (con Android SDK).

```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```

Dentro de Android Studio:
- Ve a **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
- El archivo generado quedará en `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Respaldo y restauración de datos en el teléfono

Los datos se almacenan localmente en el dispositivo (`localStorage` dentro del WebView seguro de Android).

Dentro de la app, en **Config. Fiscal → Respaldo Offline (Android / Local)** tienes tres botones:
- **Exportar respaldo (.json)**: descarga una copia completa de tus datos (productos, ventas, compras, gastos, clientes, nómina y escenarios DJ).
- **Importar respaldo (.json)**: restaura una copia previa en el mismo teléfono o en otro dispositivo.
- **Restablecer datos demo**: vuelve a cargar la base saludable *Mercado Central Habana 2026*.

---

## Estructura del proyecto

- `www/index.html` — Interfaz completa de Menta ERP Cuba adaptada a móvil/tablet.
- `www/js/offline_api.js` — Backend ligero en JavaScript que reemplaza a FastAPI + SQLite de forma 100% offline.
- `www/js/seed_data.js` — Datos demo saludables 2026 exportados desde `erp_demo_completa_2026.db`.
- `www/vendor/` — Tailwind CSS, Chart.js y Lucide Icons en local (sin CDN).
- `www/manifest.json` — Metadatos PWA opcionales.
- `capacitor.config.json` & `package.json` — Configuración de Capacitor 6.
- `.github/workflows/build-android.yml` — Compilación automática del APK en la nube.
