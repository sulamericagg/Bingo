#!/usr/bin/env node
/** Gera o par de chaves dos avisos (Web Push). Rode UMA vez e guarde como segredos do Worker — docs/CONTA.md. */
import { generateKeyPairSync } from 'node:crypto';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const j = privateKey.export({ format: 'jwk' });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url');
console.log(`Não salve isto no repositório. Cole cada valor no comando ao lado:

VAPID_PUBLIC_KEY   npx wrangler secret put VAPID_PUBLIC_KEY
${pub}

VAPID_PRIVATE_KEY  npx wrangler secret put VAPID_PRIVATE_KEY
${j.d}`);
