import * as pdfjsLib from 'pdfjs-dist';
import ePub from 'epubjs';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
}

function normalizarMaiusculasLongas(trecho: string): string {
  const palavras = trecho.split(/\s+/).filter(Boolean);
  if (palavras.length < 4) return trecho;

  const letras = trecho.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (!letras) return trecho;

  const maiusculas = letras.replace(/[^A-ZÀ-ÖØ-Þ]/g, '').length;
  const proporcaoMaiusculas = maiusculas / letras.length;

  // Se quase todo o trecho estiver em CAIXA ALTA (ex.: ROMANCE DE FICÇÃO FANTÁSTICA),
  // converte para frase natural mantendo a primeira letra maiúscula.
  if (proporcaoMaiusculas > 0.8) {
    const minusculas = trecho.toLocaleLowerCase('pt-BR');
    return minusculas.replace(/(^\s*|[.!?]\s+)([a-zà-öø-ÿ])/g, (_, prefixo, letra) => {
      return `${prefixo}${letra.toLocaleUpperCase('pt-BR')}`;
    });
  }

  return trecho;
}

function limparTextoExtraido(texto: string): string {
  let limpo = texto
    .normalize('NFC')
    .replace(/UMAHISTORIADOUNIVERSOMEFI/gi, ' UMA HISTÓRIA DO UNIVERSO MEFI ')
    .replace(/OECODAALMA/gi, ' O ECO DA ALMA ')
    .replace(/RICARDOUPITSLEALFLORES/gi, ' RICARDO UPITS LEAL FLORES ')
    .replace(/SINOPSE\s*\(QUARTA CAPA\)/gi, ' SINOPSE (QUARTA CAPA): ')
    // Junta sequências de letras isoladas separadas por espaço (ex.: "R O M A N C E" -> "ROMANCE")
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])([A-Za-zÀ-ÖØ-öø-ÿ])(?:\s+([A-Za-zÀ-ÖØ-öø-ÿ]))+(?![A-Za-zÀ-ÖØ-öø-ÿ])/g, (match) =>
      match.replace(/\s+/g, '')
    )
    // Junta fragmentos curtos colados com espaços irregulares (ex.: "v oc ê" -> "você")
    .replace(/([a-zà-öø-ÿ]{1,2})\s+([a-zà-öø-ÿ]{1,3})(?=\s|$|[.,!?;:])/g, '$1$2')
    .replace(/([a-zà-öø-ÿ])([A-ZÀ-ÖØ-Þ])/g, '$1 $2')
    .replace(/([A-ZÀ-ÖØ-Þ]{2,})([A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+)/g, '$1 $2')
    .replace(/([A-Z]{2,})\.([A-Z])/g, '$1 $2')
    .replace(/([.!?;:])([A-Za-zÀ-ÖØ-öø-ÿ])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  return normalizarMaiusculasLongas(limpo);
}

export async function extrairParagrafos(file: File): Promise<string[]> {
  const extensao = file.name.split('.').pop()?.toLowerCase();

  if (extensao === 'pdf') {
    return lerPDF(file);
  } else if (extensao === 'epub') {
    return lerEPUB(file);
  } else {
    throw new Error('Formato não suportado. Envie um arquivo PDF ou EPUB.');
  }
}

async function lerPDF(file: File): Promise<string[]> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({
    data: arrayBuffer,
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;

  let textoCompleto = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((item: any) => item.str || '');
    textoCompleto += strings.join(' ') + '\n\n';
  }

  return limparEQuebrar(textoCompleto);
}

async function lerEPUB(file: File): Promise<string[]> {
  const arrayBuffer = await file.arrayBuffer();
  const book = ePub(arrayBuffer);
  await book.ready;

  const spine = book.spine as any;
  let textoCompleto = '';

  for (const item of spine.items) {
    const doc = await item.load(book.load.bind(book));
    const texto = doc.body?.innerText || doc.body?.textContent || '';
    textoCompleto += texto + '\n\n';
    item.unload();
  }

  return limparEQuebrar(textoCompleto);
}

function limparEQuebrar(texto: string): string[] {
  return texto
    .split(/\n\s*\n/)
    .map((p) => limparTextoExtraido(p))
    .filter((p) => p.length > 20);
}
