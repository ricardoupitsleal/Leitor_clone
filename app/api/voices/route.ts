import { NextResponse } from 'next/server';

const ELEVENLABS_API_KEY =
  process.env.ELEVENLABS_API_KEY || process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY;

export async function GET() {
  if (!ELEVENLABS_API_KEY) {
    return NextResponse.json(
      { error: 'ELEVENLABS_API_KEY não configurada no servidor.' },
      { status: 500 }
    );
  }

  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: {
        'xi-api-key': ELEVENLABS_API_KEY,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const erroTexto = await res.text();
      return NextResponse.json(
        { error: `Erro ao consultar vozes na ElevenLabs: ${res.status} - ${erroTexto}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    const vozes = Array.isArray(data?.voices)
      ? data.voices.map((v: any) => ({
          voice_id: v.voice_id,
          name: v.name,
          category: v.category || 'general',
          labels: v.labels || {},
        }))
      : [];

    return NextResponse.json({ vozes });
  } catch (err) {
    console.error('Erro ao buscar vozes ElevenLabs:', err);
    return NextResponse.json(
      { error: 'Falha de rede ao buscar vozes na ElevenLabs.' },
      { status: 500 }
    );
  }
}