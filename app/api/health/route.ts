import { NextResponse } from 'next/server';
import { AI_MODELS } from '@/lib/aiRouter';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'lapisqc-studio',
    models: AI_MODELS,
    timestamp: new Date().toISOString(),
  });
}
