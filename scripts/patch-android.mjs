#!/usr/bin/env node
/*
 * Menta ERP Cuba — Parche nativo de Android aplicado en CI después de `npx cap add/sync android`.
 *
 * Objetivo: pantalla completa real (edge-to-edge) sin bandas negras en la barra de estado
 * ni en la barra de gestos, con colores e iconos que siguen el tema claro/oscuro de la app.
 *
 * - MainActivity.java: dibuja detrás de las barras del sistema, las hace transparentes,
 *   calcula los insets reales (barras + cutout + teclado) y los envía a la web
 *   (window.__erpNativeInsets / ERPAndroid.getInsets), además de aplicar el tema
 *   (ERPAndroid.setTheme) para iconos claros/oscuros y color de fondo del WebView.
 * - styles.xml / colors.xml: fondo de ventana claro (#F4F7F6) para evitar destellos negros.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidDir = path.join(root, 'android');
if (!fs.existsSync(androidDir)) {
  console.error('[patch-android] No existe android/. Ejecuta primero: npx cap add android');
  process.exit(1);
}

const gradlePath = path.join(androidDir, 'app', 'build.gradle');
const gradle = fs.readFileSync(gradlePath, 'utf8');
const nsMatch = gradle.match(/namespace\s+["']([^"']+)["']/);
const pkg = nsMatch ? nsMatch[1] : 'cu.erpcubapro.app';

const javaRoot = path.join(androidDir, 'app', 'src', 'main', 'java');
let mainActivityPath = null;
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name === 'MainActivity.java') mainActivityPath = full;
  }
})(javaRoot);
if (!mainActivityPath) {
  mainActivityPath = path.join(javaRoot, ...pkg.split('.'), 'MainActivity.java');
}
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });

const mainActivity = `package ${pkg};

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.util.Locale;

/**
 * Shell nativo edge-to-edge de Menta ERP Cuba.
 * La WebView ocupa toda la pantalla; las barras del sistema son transparentes y los
 * insets reales se comunican al frontend mediante el bridge "ERPAndroid".
 */
public class MainActivity extends BridgeActivity {

    private static final String COLOR_LIGHT = "#F4F7F6";
    private static final String COLOR_DARK = "#0B1210";
    // Mismo verde del splash nativo/web: evita un destello claro mientras carga la WebView
    private static final String COLOR_SPLASH = "#0E8E6B";

    private volatile float insetTop = 0f;
    private volatile float insetBottom = 0f;
    private volatile float insetLeft = 0f;
    private volatile float insetRight = 0f;
    private volatile float insetIme = 0f;
    private float density = 1f;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        density = getResources().getDisplayMetrics().density;
        setupEdgeToEdge();
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(Color.parseColor(COLOR_SPLASH));
            // Sin sobregiro/rebote ni resplandor de borde: scroll fluido también cuando el contenido no desborda
            bridge.getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
            bridge.getWebView().addJavascriptInterface(new NativeShell(), "ERPAndroid");
        }
    }

    private void setupEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            } else {
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }
            getWindow().setAttributes(lp);
        }

        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        // Tema claro por defecto: iconos oscuros sobre fondo claro
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(true);
        controller.setAppearanceLightNavigationBars(true);

        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            updateInsets(
                bars.left / density,
                bars.top / density,
                bars.right / density,
                bars.bottom / density,
                ime.bottom / density
            );
            return insets;
        });
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    private void updateInsets(float left, float top, float right, float bottom, float ime) {
        if (left == insetLeft && top == insetTop && right == insetRight && bottom == insetBottom && ime == insetIme) {
            return;
        }
        insetLeft = left;
        insetTop = top;
        insetRight = right;
        insetBottom = bottom;
        insetIme = ime;
        final String js = "window.__erpNativeInsets&&window.__erpNativeInsets(" + insetsJson() + ")";
        runOnUiThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    private String insetsJson() {
        return String.format(
            Locale.US,
            "{\\"top\\":%.2f,\\"bottom\\":%.2f,\\"left\\":%.2f,\\"right\\":%.2f,\\"ime\\":%.2f}",
            insetTop, insetBottom, insetLeft, insetRight, insetIme
        );
    }

    private void applyNativeTheme(final boolean dark) {
        runOnUiThread(() -> {
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().setBackgroundColor(Color.parseColor(dark ? COLOR_DARK : COLOR_LIGHT));
            }
        });
    }

    /** Bridge JS expuesto como window.ERPAndroid */
    public class NativeShell {
        @JavascriptInterface
        public String getInsets() {
            return insetsJson();
        }

        @JavascriptInterface
        public void setTheme(String mode) {
            applyNativeTheme("dark".equals(mode));
        }
    }
}
`;

const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>

    <!-- Base application theme. -->
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <!-- Customize your theme here. -->
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <!-- Fondo claro del tema Menta Aqua: evita destellos/bandas negras -->
        <item name="android:windowBackground">@color/erp_bg</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <!-- Fondo verde Menta del splash (pre-Android 12 usa el PNG degradado) -->
        <item name="android:background">@drawable/splash</item>
        <item name="android:windowBackground">@drawable/splash</item>
        <item name="windowSplashScreenBackground">@color/erp_splash</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`;

const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="erp_bg">#F4F7F6</color>
    <color name="erp_bg_dark">#0B1210</color>
    <color name="erp_splash">#0E8E6B</color>
</resources>
`;

const resRoot = path.join(androidDir, 'app', 'src', 'main', 'res');
const resValues = path.join(resRoot, 'values');
fs.mkdirSync(resValues, { recursive: true });
fs.writeFileSync(mainActivityPath, mainActivity, 'utf8');
fs.writeFileSync(path.join(resValues, 'styles.xml'), stylesXml, 'utf8');
fs.writeFileSync(path.join(resValues, 'colors.xml'), colorsXml, 'utf8');
// Nombre visible de la app (lanzador, Ajustes, título de actividad)
const stringsXml = `<?xml version='1.0' encoding='utf-8'?>
<resources>
    <string name="app_name">Menta ERP Cuba</string>
    <string name="title_activity_main">Menta ERP Cuba</string>
    <string name="package_name">${pkg}</string>
    <string name="custom_url_scheme">${pkg}</string>
</resources>
`;
fs.writeFileSync(path.join(resValues, 'strings.xml'), stringsXml, 'utf8');

/* Iconos y splash propios (Menta Aqua): reemplazan los recursos por defecto de Capacitor */
const assetRoot = path.join(root, 'scripts', 'assets');
let copiedAssets = 0;
if (fs.existsSync(assetRoot)) {
  const copyTree = (srcDir, destDir) => {
    fs.mkdirSync(destDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const src = path.join(srcDir, entry.name);
      const dest = path.join(destDir, entry.name);
      if (entry.isDirectory()) copyTree(src, dest);
      else if (/\.(png|xml)$/i.test(entry.name)) {
        fs.copyFileSync(src, dest);
        copiedAssets++;
      }
    }
  };
  copyTree(assetRoot, resRoot);
  // Fondo adaptativo del icono: verde Menta Aqua
  fs.writeFileSync(
    path.join(resValues, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#12A47C</color>\n</resources>\n`,
    'utf8'
  );
}

/*
 * Firma estable + versionCode creciente para que Android acepte la APK como ACTUALIZACIÓN.
 * Sin esto, cada runner de GitHub genera un debug.keystore distinto y Android rechaza
 * instalar encima (hay que desinstalar). La keystore queda versionada en scripts/.
 */
const keystoreSrc = path.join(root, 'scripts', 'erp-cuba-update.p12');
const keystoreDest = path.join(androidDir, 'app', 'erp-cuba-update.p12');
if (fs.existsSync(keystoreSrc)) {
  fs.copyFileSync(keystoreSrc, keystoreDest);
}
const runNumber = Number(process.env.GITHUB_RUN_NUMBER || 0);
const versionCode = runNumber > 0 ? 1000 + runNumber : 2;
const versionName = runNumber > 0 ? `1.1.${runNumber}` : '1.1';

let patchedGradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

if (fs.existsSync(keystoreSrc)) {
  if (!patchedGradle.includes('signingConfigs {')) {
    const signingBlock = `    signingConfigs {
        debug {
            storeFile file('erp-cuba-update.p12')
            storePassword 'erpcuba2026'
            keyAlias 'erpcuba'
            keyPassword 'erpcuba2026'
        }
    }
`;
    patchedGradle = patchedGradle.replace(/(\n\s*buildTypes\s*\{)/, `\n${signingBlock}$1`);
  }
  if (!patchedGradle.includes('signingConfig signingConfigs.debug')) {
    patchedGradle = patchedGradle.replace(/(buildTypes\s*\{)/, `$1
        debug {
            signingConfig signingConfigs.debug
        }`);
  }
}
if (patchedGradle !== gradle) {
  fs.writeFileSync(gradlePath, patchedGradle, 'utf8');
}

console.log('[patch-android] MainActivity parcheada:', path.relative(root, mainActivityPath));
console.log('[patch-android] styles.xml y colors.xml actualizados (fondo claro, barras transparentes)');
console.log(`[patch-android] Iconos y splash Menta ERP Cuba aplicados (${copiedAssets} archivos)`);
console.log(`[patch-android] Firma estable aplicada · versionCode ${versionCode} · versionName ${versionName}`);
