import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Reports whether Primus credentials exist. The secret is never returned. */
export function GET() {
  const appId = process.env.NEXT_PUBLIC_PRIMUS_APP_ID ?? '';
  const configured = Boolean(appId && process.env.PRIMUS_APP_SECRET);
  return NextResponse.json({ configured, appId: configured ? appId : null });
}
