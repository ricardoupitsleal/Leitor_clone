import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { PACOTES_CREDITOS } from '@/lib/pacotes';
import { verificarENotificarMargem } from '@/lib/alertaMargem';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const searchParams = req.nextUrl.searchParams;

    // 1. Modo de teste local para simular confirmação de pacote sem o checkout externo
    if (
      process.env.NODE_ENV !== 'production' &&
      body?.teste_local === true &&
      body?.user_id &&
      body?.pacote_id
    ) {
      const pacote = PACOTES_CREDITOS[body.pacote_id];
      if (!pacote) {
        return NextResponse.json({ error: 'Pacote inválido.' }, { status: 400 });
      }

      const gatewayId = body.gateway_id || `teste_mp_${Date.now()}`;
      const { data, error } = await supabaseAdmin.rpc('creditar_recarga', {
        p_user_id: body.user_id,
        p_creditos: pacote.creditos,
        p_valor_bruto: pacote.precoBRL,
        p_reserva_elevenlabs: pacote.reservaElevenLabsBRL,
        p_lucro_app: pacote.lucroAppBRL,
        p_gateway_id: gatewayId,
        p_descricao: `Teste Recarga - ${pacote.nome}`,
      });

      if (error) {
        console.error('Erro RPC creditar_recarga (teste):', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ ok: true, resultado: data });
    }

    // 2. Notificação real ou do Sandbox enviada pelo Mercado Pago
    const type = body?.type || searchParams.get('type') || searchParams.get('topic');
    const paymentId =
      body?.data?.id ||
      searchParams.get('data.id') ||
      (type === 'payment' ? searchParams.get('id') : null);

    if (type !== 'payment' || !paymentId) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const mpToken = process.env.MP_ACCESS_TOKEN?.trim();
    if (!mpToken) {
      return NextResponse.json({ error: 'MP_ACCESS_TOKEN ausente.' }, { status: 500 });
    }

    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: {
        Authorization: `Bearer ${mpToken}`,
      },
    });

    if (!mpRes.ok) {
      console.error('Falha ao consultar pagamento MP:', paymentId, mpRes.status);
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const payment = await mpRes.json();

    if (payment.status !== 'approved') {
      return NextResponse.json({ received: true, status: payment.status }, { status: 200 });
    }

    const userId = payment.metadata?.user_id;
    const pacoteId = payment.metadata?.pacote_id;
    const pacote = PACOTES_CREDITOS[pacoteId];

    if (!userId || !pacote) {
      console.error('Metadata inválida no pagamento MP:', payment.metadata);
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const { data, error } = await supabaseAdmin.rpc('creditar_recarga', {
      p_user_id: userId,
      p_creditos: pacote.creditos,
      p_valor_bruto: Number(payment.transaction_amount ?? pacote.precoBRL),
      p_reserva_elevenlabs: pacote.reservaElevenLabsBRL,
      p_lucro_app: pacote.lucroAppBRL,
      p_gateway_id: `mp_${payment.id}`,
      p_descricao: `Mercado Pago - ${pacote.nome}`,
    });

    if (error) {
      console.error('Erro ao creditar recarga no Supabase:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      await verificarENotificarMargem('Nova Compra Mercado Pago');
    } catch (alertaErr) {
      console.error('Erro ao verificar margem pós-compra:', alertaErr);
    }
    
    return NextResponse.json({ ok: true, resultado: data }, { status: 200 });
  } catch (err: any) {
    console.error('Erro interno no webhook MP:', err);
    return NextResponse.json({ error: err?.message || 'Erro interno.' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ status: 'Webhook Mercado Pago ativo' });
}   