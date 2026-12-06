import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type MobileSnapshot = {
  schemaVersion: 1;
  publishedAt: string;
  [key: string]: unknown;
};

const storage = globalThis as typeof globalThis & {
  __vibraFaunaMobileSnapshot?: MobileSnapshot;
};

export async function GET() {
  const snapshot = storage.__vibraFaunaMobileSnapshot;

  if (!snapshot) {
    return NextResponse.json(
      { status: 'waiting', message: 'Simulator has not published data yet.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    { status: 'ok', snapshot },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    !('schemaVersion' in body) ||
    body.schemaVersion !== 1
  ) {
    return NextResponse.json({ error: 'Invalid snapshot schema.' }, { status: 400 });
  }

  const snapshot = body as MobileSnapshot;

  storage.__vibraFaunaMobileSnapshot = {
    ...snapshot,
    publishedAt: new Date().toISOString(),
  };

  return NextResponse.json(
    { status: 'accepted', publishedAt: storage.__vibraFaunaMobileSnapshot.publishedAt },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
