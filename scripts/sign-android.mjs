#!/usr/bin/env node
/*
 * ERP Cuba Menta — Firma estable y versión creciente para actualizaciones Android.
 * Se ejecuta en CI después de `npx cap sync android`. Usa la misma keystore
 * versionada (scripts/erp-cuba-update.p12) para que cada APK pueda instalarse
 * encima de la anterior sin desinstalar.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const gradlePath = path.join(root, 'android', 'app', 'build.gradle');
const keystoreSrc = path.join(root, 'scripts', 'erp-cuba-update.p12');
const keystoreDest = path.join(root, 'android', 'app', 'erp-cuba-update.p12');

if (!fs.existsSync(gradlePath)) {
  console.error('[sign-android] No existe android/app/build.gradle');
  process.exit(1);
}

let gradle = fs.readFileSync(gradlePath, 'utf8');
const runNumber = Number(process.env.GITHUB_RUN_NUMBER || 0);
const versionCode = runNumber > 0 ? 1000 + runNumber : 2;
const versionName = runNumber > 0 ? `1.1.${runNumber}` : '1.1';

gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

if (fs.existsSync(keystoreSrc)) {
  fs.copyFileSync(keystoreSrc, keystoreDest);
  if (!gradle.includes('signingConfigs {')) {
    const signingBlock = `    signingConfigs {
        debug {
            storeFile file('erp-cuba-update.p12')
            storePassword 'erpcuba2026'
            keyAlias 'erpcuba'
            keyPassword 'erpcuba2026'
        }
    }
`;
    gradle = gradle.replace(/(\n\s*buildTypes\s*\{)/, `\n${signingBlock}$1`);
  }
  if (!gradle.includes('signingConfig signingConfigs.debug')) {
    gradle = gradle.replace(/(buildTypes\s*\{)/, `$1
        debug {
            signingConfig signingConfigs.debug
        }`);
  }
}

fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log(`[sign-android] Firma estable aplicada · versionCode ${versionCode} · versionName ${versionName}`);
