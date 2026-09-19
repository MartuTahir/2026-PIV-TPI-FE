#!/usr/bin/env node

/**
 * Script de configuración automática de autenticación para GitHub Packages (@2026-p4-fe/ui).
 * Configura el token de GitHub en el npm config global del usuario para que
 * `npm install` funcione de forma transparente y sin fricción.
 */

import { execSync } from 'node:child_process';
import * as readline from 'node:readline';

const ORG = '2026-p4-fe';
const REGISTRY = 'https://npm.pkg.github.com';
const SCOPE = `@${ORG}`;

console.log('======================================================');
console.log('🔐 Configuración de Acceso a @2026-p4-fe/ui (GitHub Packages)');
console.log('======================================================\n');

function hasGhCli() {
  try {
    execSync('gh --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function getGhToken() {
  try {
    const token = execSync('gh auth token', { encoding: 'utf-8' }).trim();
    return token;
  } catch {
    return null;
  }
}

function configureNpmToken(token) {
  try {
    execSync(`npm config set ${SCOPE}:registry ${REGISTRY}`, { stdio: 'inherit' });
    execSync(`npm config set //npm.pkg.github.com/:_authToken ${token}`, { stdio: 'inherit' });
    console.log('\n✅ Token de GitHub Packages configurado exitosamente en tu npm config global.');
    return true;
  } catch (error) {
    console.error('\n❌ Error al guardar el token en npm config:', error.message);
    return false;
  }
}

async function promptToken() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    console.log('ℹ️ Para generar tu Personal Access Token (Classic):');
    console.log('   1. Ingresá a: https://github.com/settings/tokens/new');
    console.log('   2. Nombre sugerido: "TPI 2026 Packages"');
    console.log('   3. Marcá únicamente el permiso: [x] read:packages');
    console.log('   4. Hacé clic en "Generate token" y copialo.\n');

    rl.question('👉 Pegá tu token de GitHub (ghp_...): ', (token) => {
      rl.close();
      resolve(token.trim());
    });
  });
}

async function main() {
  let token = null;

  if (hasGhCli()) {
    console.log('🔍 GitHub CLI (gh) detectado.');
    const currentToken = getGhToken();

    if (currentToken) {
      console.log('🔑 Obteniendo token activo de GitHub CLI...');
      token = currentToken;
    } else {
      console.log('⚠️ GitHub CLI no está autenticado.');
    }
  }

  if (!token) {
    token = await promptToken();
  }

  if (!token) {
    console.error('❌ No se proporcionó ningún token. Abortando configuración.');
    process.exit(1);
  }

  const success = configureNpmToken(token);
  if (!success) {
    process.exit(1);
  }

  console.log('\n📦 Verificando descarga de @2026-p4-fe/ui con npm install...');
  try {
    execSync('npm install', { stdio: 'inherit' });
    console.log('\n🎉 ¡Instalación completada exitosamente! El entorno está listo para desarrollar.');
  } catch {
    console.log('\n⚠️ Si recibiste un error 403 o 401:');
    console.log('   1. Asegurate de ser miembro de la organización "2026-P4-FE" en GitHub.');
    console.log('   2. Si usás GitHub CLI, asegurate de tener el permiso read:packages ejecutando:');
    console.log('      gh auth refresh -s read:packages');
    console.log('   3. Luego volvé a correr: npm run auth');
  }
}

main();
