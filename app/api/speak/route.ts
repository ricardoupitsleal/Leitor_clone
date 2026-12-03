import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) {
      return NextResponse.json(
        { error: 'Faça login para usar vozes ElevenLabs.' },
        { status: 401 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 });
    }

    const { text, voiceId, stability = 0.5, style = 0.0 } = await req.json();
    const textoLimpo = String(text || '').trim();
    if (!textoLimpo || !voiceId) {
      return NextResponse.json(
        { error: 'Texto e voz são obrigatórios.' },
        { status: 400 }
      );
    }

    const custo = textoLimpo.length;

    // Desconta os créditos antes de gerar o áudio na ElevenLabs
    const { data: debito, error: dbError } = await supabaseAdmin.rpc(
      'debitar_creditos',
      {
        p_user_id: user.id,
        p_custo: custo,
        p_descricao: `Narração (${custo} caracteres)`,
      }
    );

    const resultado = Array.isArray(debito) ? debito[0] : debito;
    if (dbError || !resultado?.sucesso) {
      return NextResponse.json(
        {
          error:
            'Créditos insuficientes. Deposite créditos para continuar usando ElevenLabs.',
          saldoAtual: resultado?.novo_saldo ?? 0,
        },
        { status: 402 }
      );
    }

    const elevenRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': process.env.ELEVENLABS_API_KEY!,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: textoLimpo,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability, similarity_boost: 0.75, style },
        }),
      }
    );

   if (!elevenRes.ok) {
  const erroElevenLabs = await elevenRes.text();
  console.error('Erro ElevenLabs TTS:', elevenRes.status, voiceId, erroElevenLabs);
      // Se a ElevenLabs falhar, devolve os créditos ao utilizador
      await supabaseAdmin.rpc('creditar_recarga', {
        p_user_id: user.id,
        p_creditos: custo,
        p_valor_bruto: 0,
        p_reserva_elevenlabs: 0,
        p_lucro_app: 0,
        p_gateway_id: `estorno_${Date.now()}_${user.id}`,
        p_descricao: 'Estorno por falha na geração de áudio',
      });
      return NextResponse.json(
        { error: 'Falha na ElevenLabs. Créditos estornados.' },
        { status: 502 }
      );
    }

    const audioBuffer = await elevenRes.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-Saldo-Creditos': String(resultado.novo_saldo),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Erro interno.' },
      { status: 500 }
    );
  }
}