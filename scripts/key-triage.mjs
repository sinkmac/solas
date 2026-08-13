/**
 * key-triage.mjs — decode the DataHub JWT payload to see which products the
 * keys grant. NEVER prints the key itself — only the decoded payload fields.
 * (WSO2 API-Manager JWT: three base64url segments; segment 2 = payload.)
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = join(__dirname, '..', '..', 'biteforecast', '.env.local');
const content = readFileSync(envPath, 'utf8');

function decodePayload(key) {
	try {
		const seg = key.split('.')[1];
		const pad = seg.length % 4 === 0 ? '' : '='.repeat(4 - (seg.length % 4));
		const json = Buffer.from(seg + pad, 'base64url').toString('utf8');
		return JSON.parse(json);
	} catch (e) {
		return { error: e.message };
	}
}

for (const line of content.split('\n')) {
	const m = line.match(/^(METOFFICE_DATAHUB_KEY|METOFFICE_DATAHUB_DEV_KEY)=(.*)$/);
	if (!m) continue;
	const [name, key] = [m[1], m[2]];
	const p = decodePayload(key);
	console.log(`\n=== ${name} (${key.length} chars) ===`);
	const apis = (p.subscribedAPIs ?? []).map((a) => `${a.name} @ ${a.context} v${a.version}`);
	console.log('subscribedAPIs:', JSON.stringify(apis, null, 0));
	console.log('keytype:', p.keytype, '| token_type:', p.token_type);
	console.log('iss:', p.iss);
	if (p.error) console.log('decode error:', p.error);
}