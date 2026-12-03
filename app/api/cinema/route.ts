import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Chave API não configurada' }, { status: 500 });
    }

    const { text, voiceId, stability, style } = await request.json();

    if (!text || !voiceId) {
      return NextResponse.json({ error: 'Texto e voiceId são obrigatórios' }, { status: 400 });
    }

    const host = ['api', 'elevenlabs', 'io'].join('.');
    const endpoint = `https://${host}/v1/text-to-speech/${voiceId}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: typeof stability === 'number' ? stability : 0.5,
          similarity_boost: 0.8,
          style: typeof style === 'number' ? style : 0.0,
          use_speaker_boost: true,
        },
      }),
    });

    if (!response.ok) {
      const erroTexto = await response.text();
      console.error('Erro ElevenLabs Speak:', response.status, erroTexto);
      return NextResponse.json({ error: erroTexto }, { status: response.status });
    }

    const audioBuffer = await response.arrayBuffer();

    return new NextResponse(audioBuffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Falha ao processar leitura' }, { status: 500 });
  }
}
