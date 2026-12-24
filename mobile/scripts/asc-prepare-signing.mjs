#!/usr/bin/env node
/**
 * Non-interactive iOS code signing setup via the App Store Connect REST API v1.
 * Generates an iOS Distribution certificate (.p12), App Store provisioning profile
 * (.mobileprovision), saves AuthKey_<KEY_ID>.p8, and writes mobile/credentials.json
 * for `eas build --platform ios --profile testflight --non-interactive`.
 *
 * Required environment variables:
 *   ASC_API_KEY_P8        - Raw PEM, \n-escaped PEM, base64 PEM, or path to AuthKey_*.p8
 *   ASC_API_KEY_ID        - App Store Connect API Key ID (e.g. ABC1234DEF)
 *   ASC_API_KEY_ISSUER_ID - App Store Connect Issuer ID (UUID)
 *
 * Optional environment variables:
 *   BUNDLE_ID             - Defaults to expo.ios.bundleIdentifier in ../app.json
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');
const credsDir = path.join(mobileRoot, 'credentials');
const API_BASE = 'https://api.appstoreconnect.apple.com/v1';

function loadP8Pem(rawValue) {
  if (!rawValue || !rawValue.trim()) {
    throw new Error('Missing ASC_API_KEY_P8 environment variable.');
  }
  const trimmed = rawValue.trim();

  // Case 1: readable file path
  if (!trimmed.includes('BEGIN') && trimmed.length < 512 && fs.existsSync(trimmed)) {
    return fs.readFileSync(trimmed, 'utf8').trim();
  }

  // Case 2: literal PEM or \n-escaped PEM
  const unescaped = trimmed.includes('\\n') ? trimmed.replace(/\\n/g, '\n') : trimmed;
  if (unescaped.includes('BEGIN PRIVATE KEY') || unescaped.includes('BEGIN EC PRIVATE KEY')) {
    return unescaped.trim();
  }

  // Case 3: base64-encoded PEM
  const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
  if (decoded.includes('BEGIN PRIVATE KEY') || decoded.includes('BEGIN EC PRIVATE KEY')) {
    return decoded;
  }

  throw new Error('ASC_API_KEY_P8 is not a valid PEM private key, base64 PEM, or readable file path.');
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function createAscJwt({ keyId, issuerId, pem }) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iss: issuerId,
      iat: now - 30,
      exp: now + 15 * 60,
      aud: 'appstoreconnect-v1',
    })
  );
  const signingInput = `${header}.${payload}`;
  const sig = crypto.sign('sha256', Buffer.from(signingInput), {
    key: pem,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${base64Url(sig)}`;
}

async function ascRequest(token, endpoint, { method = 'GET', body } = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const detail = json?.errors?.[0]?.detail || json?.errors?.[0]?.title || text.slice(0, 300);
    throw new Error(`App Store Connect API ${method} ${endpoint} failed (${res.status}): ${detail}`);
  }
  return json;
}

function readDefaultBundleId() {
  const appJsonPath = path.join(mobileRoot, 'app.json');
  const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  return appJson?.expo?.ios?.bundleIdentifier;
}

async function main() {
  const keyId = process.env.ASC_API_KEY_ID?.trim();
  const issuerId = process.env.ASC_API_KEY_ISSUER_ID?.trim();
  if (!keyId) throw new Error('Missing ASC_API_KEY_ID environment variable.');
  if (!issuerId) throw new Error('Missing ASC_API_KEY_ISSUER_ID environment variable.');

  const bundleId = process.env.BUNDLE_ID?.trim() || readDefaultBundleId();
  if (!bundleId) throw new Error('Missing BUNDLE_ID and expo.ios.bundleIdentifier in app.json.');

  const pem = loadP8Pem(process.env.ASC_API_KEY_P8);
  const token = createAscJwt({ keyId, issuerId, pem });

  // 1. Find or register the Bundle ID
  const bundleList = await ascRequest(
    token,
    `/bundleIds?filter[identifier]=${encodeURIComponent(bundleId)}`
  );
  let bundleResource = (bundleList?.data || []).find(
    (b) =>
      b.attributes?.identifier === bundleId &&
      ['IOS', 'UNIVERSAL'].includes(b.attributes?.platform)
  );
  if (!bundleResource) {
    const createdBundle = await ascRequest(token, '/bundleIds', {
      method: 'POST',
      body: {
        data: {
          type: 'bundleIds',
          attributes: {
            identifier: bundleId,
            name: 'ATELIER',
            platform: 'IOS',
          },
        },
      },
    });
    bundleResource = createdBundle.data;
  }

  // 2. Verify App Store Connect App Record exists (required before TestFlight upload)
  const appList = await ascRequest(
    token,
    `/apps?filter[bundleId]=${encodeURIComponent(bundleId)}`
  );
  const appResource = (appList?.data || [])[0];
  if (!appResource) {
    console.error(
      `No App Store Connect app record found for Bundle ID "${bundleId}".\n` +
        'Apple requires creating the app record once in the App Store Connect web UI:\n' +
        '  App Store Connect -> Apps -> "+" -> New App (Platform: iOS, Bundle ID: ' +
        bundleId +
        ')\n' +
        'Then re-run this script.'
    );
    process.exit(2);
  }
  const ascAppId = appResource.id;

  // 3. Generate RSA private key + CSR inside gitignored mobile/credentials/
  fs.mkdirSync(credsDir, { recursive: true, mode: 0o700 });
  const keyPath = path.join(credsDir, 'dist.key');
  const csrPath = path.join(credsDir, 'dist.csr');
  const cerDerPath = path.join(credsDir, 'dist.cer');
  const cerPemPath = path.join(credsDir, 'dist-cert.pem');
  const p12Path = path.join(credsDir, 'dist.p12');
  const profilePath = path.join(credsDir, 'profile.mobileprovision');
  const p8OutPath = path.join(credsDir, `AuthKey_${keyId}.p8`);

  execFileSync(
    'openssl',
    [
      'req',
      '-new',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      keyPath,
      '-out',
      csrPath,
      '-subj',
      '/CN=ATELIER Distribution/O=idiaz',
    ],
    { stdio: 'pipe' }
  );
  fs.chmodSync(keyPath, 0o600);

  const csrContent = fs.readFileSync(csrPath, 'utf8');

  // 4. Create iOS Distribution Certificate via ASC API
  const certRes = await ascRequest(token, '/certificates', {
    method: 'POST',
    body: {
      data: {
        type: 'certificates',
        attributes: {
          certificateType: 'IOS_DISTRIBUTION',
          csrContent,
        },
      },
    },
  });
  const certData = certRes.data;
  const certId = certData.id;
  fs.writeFileSync(cerDerPath, Buffer.from(certData.attributes.certificateContent, 'base64'), {
    mode: 0o600,
  });

  // Convert DER -> PEM and export PKCS#12 (.p12) with random password
  execFileSync('openssl', ['x509', '-inform', 'DER', '-in', cerDerPath, '-out', cerPemPath], {
    stdio: 'pipe',
  });
  const p12Password = crypto.randomBytes(24).toString('hex');
  execFileSync(
    'openssl',
    [
      'pkcs12',
      '-export',
      '-inkey',
      keyPath,
      '-in',
      cerPemPath,
      '-out',
      p12Path,
      '-passout',
      'env:P12_PASSWORD',
    ],
    {
      stdio: 'pipe',
      env: { ...process.env, P12_PASSWORD: p12Password },
    }
  );
  fs.chmodSync(p12Path, 0o600);

  // 5. Create IOS_APP_STORE provisioning profile bound to Bundle ID + new certificate
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 12);
  const profileName = `ATELIER AppStore ${stamp}`;
  const profileRes = await ascRequest(token, '/profiles', {
    method: 'POST',
    body: {
      data: {
        type: 'profiles',
        attributes: {
          name: profileName,
          profileType: 'IOS_APP_STORE',
        },
        relationships: {
          bundleId: {
            data: { type: 'bundleIds', id: bundleResource.id },
          },
          certificates: {
            data: [{ type: 'certificates', id: certId }],
          },
        },
      },
    },
  });
  const profileData = profileRes.data;
  fs.writeFileSync(
    profilePath,
    Buffer.from(profileData.attributes.profileContent, 'base64'),
    { mode: 0o600 }
  );

  // 6. Save .p8 key file & credentials.json (all gitignored, chmod 0600)
  fs.writeFileSync(p8OutPath, pem + '\n', { mode: 0o600 });
  const credentialsJsonPath = path.join(mobileRoot, 'credentials.json');
  fs.writeFileSync(
    credentialsJsonPath,
    JSON.stringify(
      {
        ios: {
          provisioningProfilePath: 'credentials/profile.mobileprovision',
          distributionCertificate: {
            path: 'credentials/dist.p12',
            password: p12Password,
          },
        },
      },
      null,
      2
    ) + '\n',
    { mode: 0o600 }
  );

  // Safe summary — never log private keys, PEM contents, or passwords
  console.log(
    JSON.stringify(
      {
        ok: true,
        bundleId,
        ascAppId,
        certificateId: certId,
        profileId: profileData.id,
        profileName,
        p8Path: `credentials/AuthKey_${keyId}.p8`,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err?.message || String(err));
  process.exit(1);
});
