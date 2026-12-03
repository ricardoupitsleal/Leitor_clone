import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { PACOTES_CREDITOS } from '@/lib/pacotes';

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    if (!user) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 });
    }

    const { pacoteId } = await req.json();
    const pacote = PACOTES_CREDITOS[pacoteId];
    if (!pacote) {
      return NextResponse.json({ error: 'Pacote inválido.' }, { status: 400 });
    }

    // Verifica capacidade real disponível na conta da ElevenLabs
    const elApiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (elApiKey) {
      const elRes = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
        headers: { 'xi-api-key': elApiKey },
        cache: 'no-store',
      });

      if (elRes.ok) {
        const sub = await elRes.json();
        const disponivelEleven =
          Number(sub.character_limit || 0) - Number(sub.character_count || 0);

        const { data: perfis } = await supabaseAdmin
          .from('profiles')
          .select('creditos');

        const comprometidoClientes = (perfis || []).reduce(
          (acc, item) => acc + Number(item.creditos || 0),
          0
        );

        const margemLivreReal = disponivelEleven - comprometidoClientes;
        const creditosNecessarios = Number(pacote.creditos || 0);

        if (margemLivreReal < creditosNecessarios) {
          return NextResponse.json(
            {
              error:
                'Capacidade de geração ElevenLabs temporariamente limitada para este pacote. Tente novamente em breve.',
            },
            { status: 503 }
          );
        }
      }
    }
    const mpToken = process.env.MP_ACCESS_TOKEN?.trim();
    if (!mpToken) {
      return NextResponse.json(
        { error: 'Token do Mercado Pago não configurado.' },
        { status: 500 }
      );
    }

    const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
const rawOrigin = forwardedHost ? `https://${forwardedHost}` : req.nextUrl.origin;
const appUrl = (process.env.NEXT_PUBLIC_APP_URL || rawOrigin).replace(/\/$/, '');
const isLocalhost = appUrl.includes('localhost') || appUrl.includes('127.0.0.1');

    const payload: Record<string, unknown> = {
      items: [
        {
          id: pacote.id,
          title: pacote.nome,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: Number(pacote.precoBRL),
        },
      ],
      metadata: {
        user_id: user.id,
        pacote_id: pacote.id,
      },
      back_urls: {
        success: `${appUrl}/?pagamento=sucesso`,
        failure: `${appUrl}/?pagamento=erro`,
        pending: `${appUrl}/?pagamento=pendente`,
      },
     payment_methods: {
    excluded_payment_types: [
      { id: 'credit_card' },
      { id: 'prepaid_card' },
      { id: 'debit_card' },
      { id: 'ticket' },
    ],
    default_payment_method_id: 'pix',
      },
    };

    if (!isLocalhost && appUrl.startsWith('https://')) {
      payload.auto_return = 'approved';
      payload.notification_url = `${appUrl}/api/webhook/mercadopago`;
    }

    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mpToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const pref = await mpRes.json();

    if (!mpRes.ok) {
      console.error('Erro Mercado Pago:', mpRes.status, JSON.stringify(pref));
      return NextResponse.json(
        { error: pref?.message || 'Erro ao criar checkout no Mercado Pago.' },
        { status: 500 }
      );  
    }

    const checkoutUrl = pref.init_point || pref.sandbox_init_point;
        if (!checkoutUrl) {
      return NextResponse.json(
        { error: 'Link de pagamento não retornado pelo Mercado Pago.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ checkoutUrl });
  } catch (err) {
    console.error('Erro interno em /api/checkout:', err);
    return NextResponse.json(
      { error: 'Erro interno ao criar checkout.' },
      { status: 500 }
    );
  }
}