import { NextResponse } from 'next/server';

const API_KEY =
  process.env.GEMINI_API_KEY ||
  process.env.GOOGLE_API_KEY ||
  process.env.GOOGLE_GEMINI_API_KEY;

function detectarLocalmente(texto: string) {
  const encontrados = new Map<string, 'M' | 'F'>();
  const ignorar = new Set([
    'Capítulo', 'Parte', 'Livro', 'Versão', 'Brasil', 'Edição', 'Modelo',
    'Métrica', 'Protocolos', 'Convergência', 'Ciência', 'Espiritualidade',
    'Povos', 'Estelares', 'Escada', 'Cósmica', 'Evolução', 'Universo', 'Mefi',
    'Ricardo', 'Upits', 'Leal', 'Flores', 'Sinopse', 'Introdução', 'Prólogo',
    'Aurora', 'Narrador'
  ]);

 const verbosFala = 'disse|falou|perguntou|respondeu|sussurrou|gritou|murmurou|exclamou|alertou|sugeriu|completou|continuou|afirmou|negou|ordenou|pediu|explicou|observou|comentou|retrucou|avisou|garantiu|concluiu';

  const regexFala = new RegExp(`(?:${verbosFala})\\s+([A-ZÁÉÍÓÚÂÊÎÔÛÃÕÇ][a-záéíóúâêîôûãõç]{2,})`, 'g');
  let m;
  while ((m = regexFala.exec(texto)) !== null) {
    const nome = m.at(1);
    if (nome && !ignorar.has(nome)) {
      encontrados.set(nome, nome.endsWith('a') ? 'F' : 'M');
    }
  }

  const regexAntes = new RegExp(`([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,})\\s+(?:${verbosFala})`, 'g');
  while ((m = regexAntes.exec(texto)) !== null) {
    const nome = m.at(1);
    if (nome && !ignorar.has(nome)) {
      encontrados.set(nome, nome.endsWith('a') ? 'F' : 'M');
    }
  }

  return Array.from(encontrados.entries()).map(([nome, genero]) => ({ nome, genero }));
}


function segmentarLocalmente(texto: string, elenco: string[]) {
  const limpa = texto.trim();

  // Caso 1: Parágrafo brasileiro começando com travessão (ex: "— Fala — respondeu Sterlina.")
  if (limpa.startsWith('—') || limpa.startsWith('-')) {
    const partes = limpa.split(/\s+—\s+/);
    const falaPrincipal = partes.at(0) || limpa;
    const restoNarrador = partes.slice(1).join(' — ');

    // Descobre quem falou olhando primeiro a indicação do narrador ("respondeu Sterlina")
    const textoBusca = restoNarrador || limpa;
    const personagemEncontrado =
      elenco.find((nome) =>
        new RegExp(`\\b${nome}\\b`, 'i').test(textoBusca)
      ) ||
      elenco.find((nome) =>
        new RegExp(`\\b${nome}\\b`, 'i').test(limpa)
      ) ||
      elenco.at(0) ||
      'Narrador';

    const resultado = [{ personagem: personagemEncontrado, texto: falaPrincipal }];
    if (restoNarrador.trim()) {
      resultado.push({ personagem: 'Narrador', texto: `— ${restoNarrador}` });
    }
    return resultado;
  }

  // Caso 2: Aspas ou travessões no meio da narração
  const partes = texto.split(/(—[^—\n]+|"[^"]+"|“[^”]+”)/g).filter((p) => p.trim().length > 0);
  if (partes.length <= 1) {
    return [{ personagem: 'Narrador', texto }];
  }

  const primeiroPersonagem = elenco.at(0) || 'Narrador';
  return partes.map((parte) => {
    const t = parte.trim();
    const ehDialogo = t.startsWith('—') || t.startsWith('"') || t.startsWith('“');
    if (!ehDialogo) return { personagem: 'Narrador', texto: parte };

    const mencionado = elenco.find((nome) =>
      texto.toLowerCase().includes(nome.toLowerCase())
    );
    return { personagem: mencionado || primeiroPersonagem, texto: parte };
  });
}


export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { acao, texto, elenco } = body;

    if (acao === 'detectar') {
      if (API_KEY) {
        try {
         const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${API_KEY}`;
         const prompt = `Analise o trecho de livro abaixo e extraia TODOS os nomes próprios de personagens que falam, são citados ou participam da história.
Atenção: o texto pode conter palavras coladas, sílabas quebradas ou espaços irregulares devido à extração de PDF. Reconstrua mentalmente os nomes corretos antes de responder.
Retorne APENAS um JSON válido neste formato exato:
{"personagens": [{"nome": "Nome", "genero": "M" ou "F"}]}
Não inclua "Narrador".

Texto:
${String(texto || '').slice(0, 35000)}`;

          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          });

          if (res.ok) {
          const data = await res.json();
          const rawText = data?.candidates?.at(0)?.content?.parts?.at(0)?.text || '';
          const jsonLimpo = rawText.replace(/```json|```/g, '').trim();
          const parsed = JSON.parse(jsonLimpo);
          if (Array.isArray(parsed.personagens) && parsed.personagens.length > 0) {
            return NextResponse.json(parsed);
          }
        
        } else {
          const erroTexto = await res.text();
          console.warn('Gemini retornou status:', res.status, erroTexto);
        }
        } catch (err) {
          console.warn('Gemini indisponível, usando detecção local:', err);
        }
      }

      return NextResponse.json({ personagens: detectarLocalmente(String(texto || '')) });
    }

    if (acao === 'segmentar') {
      const listaElenco = Array.isArray(elenco) ? elenco : [];

      if (API_KEY && listaElenco.length > 0) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${API_KEY}`;
          const prompt = `Divida o parágrafo abaixo em segmentos sequenciais identificando quem fala cada trecho.
O parágrafo pode ter falhas de espaçamento vindas da extração de PDF.
Personagens cadastrados: ${listaElenco.join(', ')}.
REGRAS:
1. Corrija apenas falhas de espaçamento da extração do PDF (palavras coladas ou letras/sílabas separadas por espaços), sem reescrever, resumir ou alterar o sentido do texto.
2. Narração pertence ao "Narrador". Diálogos pertencem ao personagem que fala.
3. Retorne APENAS JSON: {"falas": [{"personagem": "Narrador", "texto": "trecho"}]}

Parágrafo:
${texto}`;

          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const rawText = data?.candidates?.at(0)?.content?.parts?.at(0)?.text || '';
            const jsonLimpo = rawText.replace(/```json|```/g, '').trim();
            const parsed = JSON.parse(jsonLimpo);
            if (Array.isArray(parsed.falas) && parsed.falas.length > 0) {
              return NextResponse.json(parsed);
            }
          }
        } catch {
          // Segue para fallback local
        }
      }

      return NextResponse.json({ falas: segmentarLocalmente(String(texto || ''), listaElenco) });
    }

    return NextResponse.json({ error: 'Ação inválida' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Erro ao processar personagens' },
      { status: 500 }
    );
  }
}
