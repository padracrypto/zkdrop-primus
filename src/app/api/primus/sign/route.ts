import { NextResponse } from 'next/server';
import { PrimusZKTLS } from '@primuslabs/zktls-js-sdk';
import { isAddress, zeroAddress } from 'viem';
import { TASKS } from '@/config/taskCatalog';
import { clientIp, rateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';

const MAX_BODY = 10_000;

/** Every field the SDK's AttRequest serializes (@primuslabs/zktls-js-sdk 0.3.16). */
const ALLOWED_PARAMS = new Set([
  'appId', 'attTemplateID', 'userAddress', 'timestamp', 'attMode', 'attConditions', 'additionParams',
  'requestid', 'backUrl', 'computeMode', 'extendedParams', 'noProxy', 'allJsonResponseFlag', 'timeout',
  'closeDataSourceOnProofComplete',
]);

const fail = (error: string, status = 400, headers?: HeadersInit) =>
  NextResponse.json({ error }, { status, headers });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Signs attestation requests with the app secret, only for our live templates. */
export async function POST(req: Request) {
  const retryAfter = rateLimit(clientIp(req.headers));
  if (retryAfter) return fail('Too many requests', 429, { 'Retry-After': String(retryAfter) });

  const appId = process.env.NEXT_PUBLIC_PRIMUS_APP_ID;
  const secret = process.env.PRIMUS_APP_SECRET;
  if (!appId || !secret) return fail('Primus is not configured', 503);

  let signParams: string;
  let params: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail('Request too large', 413);
    const body: unknown = JSON.parse(raw);
    if (!isObject(body) || Object.keys(body).join() !== 'signParams' || typeof body.signParams !== 'string') {
      return fail('Invalid request');
    }
    signParams = body.signParams;
    const parsed: unknown = JSON.parse(signParams);
    if (!isObject(parsed)) return fail('Invalid request');
    params = parsed;
  } catch {
    return fail('Invalid JSON');
  }

  if (Object.keys(params).some((k) => !ALLOWED_PARAMS.has(k))) return fail('Unknown parameter');
  if (params.appId !== appId) return fail('Unknown appId');
  if (!TASKS.some((t) => t.mode === 'live' && t.templateId === params.attTemplateID)) {
    return fail('Template not allowed');
  }
  const { userAddress } = params;
  if (typeof userAddress !== 'string' || !isAddress(userAddress) || userAddress === zeroAddress) {
    return fail('Invalid address');
  }

  try {
    const primus = new PrimusZKTLS();
    await primus.init(appId, secret);
    return NextResponse.json({ signResult: await primus.sign(signParams) });
  } catch {
    return fail('Signing failed', 500); // do not echo SDK errors
  }
}
