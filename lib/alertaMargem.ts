import { createClient } from '@supabase/supabase-js';

let ultimoAlertaWhats = 0;
const INTERVALO_ALERTA_MS = 6 * 60 * 60 * 1000; // 6 horas entre alertas

export async function verificarENotificarMargem(origem = 'Sistema') {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const elevenKey = process.env.ELEVENLABS_API_KEY!;

  const elRes = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': elevenKey },
    cache: 'no-store',
  });

  if (!elRes.ok) {
    const errText = await elRes.text();
    throw new Error(`Erro ao consultar ElevenLabs (${elRes.status}): ${errText}`);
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

  const { data: saldos, error: dbError } = await supabaseAdmin
    .from('carteiras_creditos')
    .select('saldo_creditos');

  if (dbError) {
    throw new Error(`Erro ao consultar carteiras_creditos: ${dbError.message}`);
  }

  const comprometidoClientes = (saldos || []).reduce((acc: number, row: any) => {
    const valor = Number(row?.saldo_creditos ?? 0);
    return acc + (Number.isFinite(valor) ? valor : 0);
  }, 0);

  const margemLivreReal = disponivelEleven - comprometidoClientes;

  if (margemLivreReal < 0) {
    await dispararWhatsApp(
      origem,
      disponivelEleven,
      comprometidoClientes,
      margemLivreReal
    );
  }

  return {
    characterLimit,
    characterCount,
    disponivelEleven,
    comprometidoClientes,
    margemLivreReal,
  };
}

async function dispararWhatsApp(
  origem: string,
  disponivel: number,
  vendido: number,
  margem: number
) {
  const agora = Date.now();
  if (agora - ultimoAlertaWhats < INTERVALO_ALERTA_MS) return;

  const phone = process.env.ADMIN_WHATSAPP_PHONE || '554198837405';
  const apiKey = process.env.CALLMEBOT_API_KEY;
  if (!apiKey) return;

  ultimoAlertaWhats = agora;

  const texto =
    `⚠️ *ALERTA LEITOR CLONE (${origem})*\n\n` +
    `A Margem Livre Real ficou negativa!\n` +
    `• Disponível ElevenLabs: *${disponivel.toLocaleString('pt-BR')} chars*\n` +
    `• Vendido aos Clientes: *${vendido.toLocaleString('pt-BR')} chars*\n` +
    `• Margem Livre Real: *${margem.toLocaleString('pt-BR')} chars*`;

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