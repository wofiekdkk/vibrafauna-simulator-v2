import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const store = globalThis as typeof globalThis & {
  __vibraFaunaCameraFrames?: Map<string, Uint8Array>;
};

function getFrames(): Map<string, Uint8Array> {
  if (!store.__vibraFaunaCameraFrames) {
    store.__vibraFaunaCameraFrames = new Map<string, Uint8Array>();
  }
  return store.__vibraFaunaCameraFrames;
}

function validCameraId(id: string): boolean {
  return /^CAM0[1-8]$/.test(id);
}

export async function GET(
  _request: NextRequest,
  context: { params: { id: string } },
) {
  const id = context.params.id.toUpperCase();

  if (!validCameraId(id)) {
    return NextResponse.json({ error: 'Unknown camera ID.' }, { status: 400 });
  }

  const frame = getFrames().get(id);

  if (!frame) {
    return NextResponse.json(
      { status: 'waiting', cameraId: id, message: 'No camera frame has been published yet.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return new NextResponse(frame, {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(frame.byteLength),
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-VibraFauna-Camera': id,
    },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: { id: string } },
) {
  const id = context.params.id.toUpperCase();

  if (!validCameraId(id)) {
    return NextResponse.json({ error: 'Unknown camera ID.' }, { status: 400 });
  }

  const contentType = request.headers.get('content-type')?.split(';')[0].trim();

  if (contentType !== 'image/jpeg') {
    return NextResponse.json({ error: 'Expected image/jpeg.' }, { status: 415 });
  }

  const bytes = new Uint8Array(await request.arrayBuffer());

  if (bytes.byteLength < 4 || bytes.byteLength > 8 * 1024 * 1024) {
    return NextResponse.json({ error: 'JPEG frame size must be between 4 bytes and 8 MB.' }, { status: 413 });
  }

  // JPEG files begin with FF D8 FF.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return NextResponse.json({ error: 'Invalid JPEG frame.' }, { status: 400 });
  }

  getFrames().set(id, bytes);

  return NextResponse.json({
    status: 'accepted',
    cameraId: id,
    bytes: bytes.byteLength,
    receivedAt: new Date().toISOString(),
  }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
