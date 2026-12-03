import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Chave API não configurada' }, { status: 500 });
    }

    const { audioBase64, name } = await request.json();

    if (!audioBase64) {
      return NextResponse.json({ error: 'Áudio obrigatório' }, { status: 400 });
    }

    const buffer = Buffer.from(audioBase64, 'base64');
    const blobPronto = new Blob([buffer], { type: 'audio/webm' });

    const elevenLabsForm = new FormData();
    elevenLabsForm.append('name', name || 'Voz Leitor Clone');
    elevenLabsForm.append('files', blobPronto, 'amostra.webm');
    elevenLabsForm.append('remove_background_noise', 'true');

    const host = ['api', 'elevenlabs', 'io'].join('.');
    const endpoint = `https://${host}/v1/voices/add`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
      },
      body: elevenLabsForm,
    });

    const textoResposta = await response.text();
    let data: any = {};
    try {
      data = JSON.parse(textoResposta);
    } catch {
      data = { message: textoResposta };
    }

    if (!response.ok) {
      const msg = data.detail?.message || data.message || `Erro ${response.status} na ElevenLabs`;
      return NextResponse.json({ error: msg }, { status: response.status });
    }

    return NextResponse.json({ voice_id: data.voice_id });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Falha interna no servidor' }, { status: 500 });
  }
}
