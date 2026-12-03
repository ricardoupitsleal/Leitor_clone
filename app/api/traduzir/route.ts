import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { texto, idiomaDestino = 'pt' } = await req.json();

    if (!texto || !texto.trim()) {
      return NextResponse.json({ error: 'Texto vazio' }, { status: 400 });
    }

           const base = 'https://translate.' + 'googleapis.com/translate_a/single';
    const url = `${base}?client=gtx&sl=auto&tl=${idiomaDestino}&dt=t&q=${encodeURIComponent(texto)}`;

    const resposta = await fetch(url);
    const dados = await resposta.json();

    const textoTraduzido = dados?.[0]?.map((item: any) => item[0]).join('') || texto;

    return NextResponse.json({ textoTraduzido });
  } catch (error) {
    console.error('Erro ao traduzir:', error);
    return NextResponse.json({ error: 'Falha ao traduzir texto' }, { status: 500 });
  }
}
