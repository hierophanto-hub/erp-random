# ERP Cuba Menta — Proyecto Android 100% Offline (Capacitor)

Esta versión parte directamente del código base del APK donde la **barra superior colapsable funcionaba correctamente**, incorporando las correcciones críticas, de rendimiento, animaciones e identidad visual propia (**ERP Cuba Menta**, `cu.erpcubamenta.app`, instalable en paralelo sin sobrescribir *ERP Cuba Pro*).

---

## Cómo compilar el APK (gratis en GitHub Actions)

1. Crea un repositorio nuevo en GitHub (privado o público) o actualiza tu repo subiendo **todo el contenido** de esta carpeta, incluyendo `.github/` y `resources/`.
2. Ve a la pestaña **Actions** y deja correr **Build Android APK (ERP Cuba Menta)** (o lánzalo con **Run workflow**).
3. El workflow instala automáticamente los plugins nativos de Capacitor (`@capacitor/filesystem`, `@capacitor/share`, `@capacitor/app`, `@capacitor/splash-screen`), reemplaza los íconos por el logo propio de **ERP Cuba Menta** y compila el APK.
4. Descarga el artefacto **`erp-cuba-menta-debug-apk`**, descomprímelo e instala `app-debug.apk`.

---

## Correcciones principales incluidas en esta versión

- **Plugins nativos reales en `package.json`:** `@capacitor/filesystem`, `@capacitor/share` (respaldo nativo real en Android), `@capacitor/app` (botón físico Atrás cierra menús/hojas antes de salir) y `@capacitor/splash-screen` (sin la "X" azul por defecto).
- **Ícono propio:** `resources/icon.png`, `www/icon-192.png` y `www/icon-512.png`, aplicados automáticamente a `mipmap-*` durante la compilación.
- **Splash breve y suave:** logo animado de `0.65 s` con fundido de `0.32 s` (sin flash).
- **Barra superior original preservada + fluidez:** mantiene exactamente la estructura colapsable de la build que te funcionaba bien, reduciendo `backdrop-filter` de `26px` a `14px` y añadiendo `overscroll-behavior-y: contain`.
- **Speed-dial compacto en Inicio:** el botón circular `+` en color menta se expande hacia arriba en iconos compactos del mismo color (**Venta** más cerca del pulgar, **Gasto** y **Compra**) con fondo atenuado. Se eliminó la sección duplicada *Acciones rápidas* y se corrigieron todos los botones `data-quick` sin `data-action="quick"`.
- **Sin destello del FAB al cambiar de pestaña:** el botón flotante espera a que termine de montarse el contenido de la pantalla antes de mostrarse.
- **Listas de Ventas rápidas:** carga por bloques de **50 en 50** con botón *"Mostrar más"* en vez de pintar todo el año de golpe.
- **Hojas inferiores con deslizamiento y borradores:** desliza hacia abajo desde la barra/cabecera para cerrar; cerrar con deslizamiento/X/fondo guarda borrador y al reabrir muestra *"Borrador recuperado · Descartar"*. Cancelar o guardar limpia el borrador.
- **Protección real de datos:** `saveDB()` avisa si el almacenamiento está lleno (ya no finge que guardó); `loadDB()` nunca sobrescribe una base dañada con datos demo; importar respaldo valida el formato y pide confirmación; recordatorio sutil si pasan 7 días sin respaldar; elección inicial entre *Ver datos demo* o *Empezar vacío*.
- **Reglas de negocio:** ventas a crédito bloqueadas para *Público General*, y corrección del bug de SKU duplicado al desactivar/recrear un producto.

---

## Base demo incluida

`www/js/seed_data.js` mantiene la base saludable **Mercado Central Habana 2026** (24 productos, 16 clientes, 852 ventas, 7 trabajadores, 132 pagos de nómina y 3 escenarios DJ).
