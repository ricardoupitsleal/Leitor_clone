import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const ADMIN_EMAIL = 'ricardoupitsleal@gmail.com';

let ultimoAlertaWhats = 0;
const INTERVALO_ALERTA_MS = 6 * 60 * 60 * 1000; // 6 horas entre alertas

async function notificarWhatsMargemNegativa(
  disponivel: number,
  vendido: number,
  margem: number
) {
  const agora = Date.now();
  if (agora - ultimoAlertaWhats < INTERVALO_ALERTA_MS) return;

  const phone = process.env.ADMIN_WHATSAPP_PHONE || '5541998837405';
  const apiKey = process.env.CALLMEBOT_API_KEY;

  ultimoAlertaWhats = agora;

  const texto =
    `⚠️ *ALERTA LEITOR CLONE*\n\n` +
    `A Margem Livre Real ficou negativa!\n` +
    `• Disponível ElevenLabs: *${disponivel.toLocaleString('pt-BR')} chars*\n` +
    `• Vendido aos Clientes: *${vendido.toLocaleString('pt-BR')} chars*\n` +
    `• Margem Livre Real: *${margem.toLocaleString('pt-BR')} chars*`;

  if (!apiKey) {
    console.warn('[ALERTA MARGEM NEGATIVA - SEM CALLMEBOT_API_KEY]', {
      phone,
      texto,
    });
    return;
  }

  const url = `https://api.callmebot.com/whatsapp.php?phone=${phone}&text=${encodeURIComponent(
    texto
  )}&apikey=${apiKey}`;

  try {
    const res = await fetch(url, { cache: 'no-store' });
    const corpo = await res.text();
    console.log('[CALLMEBOT RESPOSTA]', res.status, corpo);
  } catch (err) {
    console.error('Falha ao enviar alerta WhatsApp:', err);
  }
}
export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    if (!token) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey);
    const { data: userData, error: userError } = await supabaseUser.auth.getUser(token);

    if (userError || !userData?.user) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 });
    }

    if (userData.user.email?.toLowerCase() !== ADMIN_EMAIL) {
      return NextResponse.json({ error: 'Acesso restrito.' }, { status: 403 });
    }

    const elRes = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY! },
      cache: 'no-store',
    });

    if (!elRes.ok) {
      const errText = await elRes.text();
      return NextResponse.json(
        { error: `Erro ao consultar ElevenLabs (${elRes.status}): ${errText}` },
        { status: 502 }
      );
    }

    const sub = await elRes.json();
    const characterLimit = Number(sub.character_limit || 0);
    const characterCount = Number(sub.character_count || 0);
    const disponivelEleven = Math.max(0, characterLimit - characterCount);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Consulta os saldos atuais na tabela carteiras_creditos
    const { data: saldos, error: dbError } = await supabaseAdmin
      .from('carteiras_creditos')
      .select('saldo_creditos');

    if (dbError) {
      return NextResponse.json(
        { error: `Erro ao consultar carteiras_creditos: ${dbError.message}` },
        { status: 500 }
      );
    }

    const comprometidoClientes = (saldos || []).reduce((acc: number, row: any) => {
      const valor = Number(row?.saldo_creditos ?? 0);
      return acc + (Number.isFinite(valor) ? valor : 0);
    }, 0);

    const margemLivreReal = disponivelEleven - comprometidoClientes;

    if (margemLivreReal < 0) {
      await notificarWhatsMargemNegativa(
        disponivelEleven,
        comprometidoClientes,
        margemLivreReal
      );
    }
    return NextResponse.json({
      characterLimit,
      characterCount,
      disponivelEleven,
      comprometidoClientes,
      margemLivreReal,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Erro interno ao verificar saldo.' },
      { status: 500 }
    );
  }
}