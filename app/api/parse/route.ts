import { NextResponse } from 'next/server';

const PDFParser = require('pdf2json');

function normalizarMaiusculasLongas(trecho: string): string {
  const palavras = trecho.split(/\s+/).filter(Boolean);
  if (palavras.length < 4) return trecho;

  const letras = trecho.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (!letras) return trecho;

  const maiusculas = letras.replace(/[^A-ZÀ-ÖØ-Þ]/g, '').length;
  const proporcaoMaiusculas = maiusculas / letras.length;

  if (proporcaoMaiusculas > 0.8) {
    const minusculas = trecho.toLocaleLowerCase('pt-BR');
    return minusculas.replace(/(^\s*|[.!?]\s+)([a-zà-öø-ÿ])/g, (_, prefixo, letra) => {
      return `${prefixo}${letra.toLocaleUpperCase('pt-BR')}`;
    });
  }

  return trecho;
}

function limparTextoExtraido(texto: string): string {
  const termosConhecidos = [
    'O Devorador da Luz',
    'Devorador da Luz',
    'Devorador',
    'Ricardo Upits Leal Flores',
    'Page',
    'of',
    'ROMANCE',
    'DE',
    'FICÇÃO',
    'FANTÁSTICA',
    'E',
    'ESPIRITUAL',
    'Romance',
    'Ficção',
    'Fantástica',
    'Espiritual',
    'NOTA DE ABERTURA',
    'Nota de Abertura',
    'POSFÁCIO',
    'Posfácio',
    'EPÍLOGO',
    'Epílogo',
    'CAPÍTULO',
    'Capítulo',
    'leitor',
    'esta obra',
    'antes de',
    'mergulhar',
    'nas páginas',
    'importante',
    'fazer',
    'um convite',
    'sincero',
    'Aethelgard',
    'Eliam',
    'Sora',
    'Horácio',
    'Míriam',
    'Aurelion',
    'Bram',
    'Lúcifer',
    'Helena',
    'Julian',
    'Stera',
    'MEFI',
  ];

  let limpo = texto
    .normalize('NFC')
    .replace(/Page\s*\d+\s*of\s*\d+/gi, ' ')
    .replace(/O\s*Devorador\s*da\s*Luz\s*[—–-]\s*Ricardo\s*Upits\s*Leal\s*Flores/gi, ' ')
    .replace(/UMAHISTORIADOUNIVERSOMEFI/gi, ' UMA HISTÓRIA DO UNIVERSO MEFI ')
    .replace(/OECODAALMA/gi, ' O ECO DA ALMA ')
    .replace(/RICARDOUPITSLEALFLORES/gi, ' RICARDO UPITS LEAL FLORES ')
    .replace(/SINOPSE\s*\(QUARTA CAPA\)/gi, ' SINOPSE (QUARTA CAPA): ');

  for (const termo of termosConhecidos) {
    const escapado = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    const regexTermo = new RegExp(`(${escapado})`, 'gi');
    limpo = limpo.replace(regexTermo, ' $1 ');
  }

  limpo = limpo
    .replace(
      /(?:^|[\s([{"'“‘])([A-Za-zÀ-ÖØ-öø-ÿ])(?:\s+([A-Za-zÀ-ÖØ-öø-ÿ])){2,}(?=[\s)\]}.,!?;:"""'’]|$)/g,
      (trecho) => trecho.replace(/\s+/g, '')
    )
    .replace(/([a-zà-öø-ÿ])([A-ZÀ-ÖØ-Þ])/g, '$1 $2')
    .replace(/([A-ZÀ-ÖØ-Þ]{2,})([A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+)/g, '$1 $2')
    .replace(/([A-Z]{2,})\.([A-Z])/g, '$1 $2')
    .replace(/([.!?;:])([A-Za-zÀ-ÖØ-öø-ÿ])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

    limpo = limpo
    // Remove espaço antes de vírgula, ponto e vírgula, dois pontos, exclamação ou interrogação
    .replace(/\s+([,.;:!?])/g, '$1')
    // Separa casos comuns colados com "é" ou "e" (ex.: "éum" -> "é um", "obraé" -> "obra é")
    .replace(/([a-zà-öø-ÿ])é([a-zà-öø-ÿ]{2,})/gi, '$1 é $2')
    .replace(/\b(é)(um|uma|o|a|os|as|que|de|do|da|em|no|na|para|com)\b/gi, '$1 $2')
    // Normaliza espaços múltiplos restantes
    .replace(/\s{2,}/g, ' ')
    .trim();
  return normalizarMaiusculasLongas(limpo);
}

export async function POST(req: Request) {
  try {
    const arrayBuffer = await req.arrayBuffer();
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return NextResponse.json({ error: 'Arquivo vazio recebido.' }, { status: 400 });
    }

    const buffer = Buffer.from(arrayBuffer);

    const textoCompleto: string = await new Promise((resolve, reject) => {
      const pdfParser = new PDFParser(null, 1);
      pdfParser.on('pdfParser_dataError', (errData: any) => reject(errData.parserError));
      pdfParser.on('pdfParser_dataReady', () => {
        resolve(pdfParser.getRawTextContent());
      });
      pdfParser.parseBuffer(buffer);
    });

    const paragrafos = textoCompleto
      .replace(/\r\n/g, '\n')
      .replace(/----------------Page \(\d+\) Break----------------/g, '\n\n')
      .split(/\n\s*\n/)
      .map((p) => limparTextoExtraido(p))
      .filter((p) => p.length > 20);

    return NextResponse.json({ paragrafos });
  } catch (error: any) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}