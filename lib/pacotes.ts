export interface PacoteCredito {
  id: string;
  nome: string;
  creditos: number;
  precoBRL: number;
  reservaElevenLabsBRL: number;
  lucroAppBRL: number;
}

export const PACOTES_CREDITOS: Record<string, PacoteCredito> = {
  leitor: {
    id: 'leitor',
    nome: 'Pacote Leitor (10.000 caracteres)',
    creditos: 10000,
    precoBRL: 19.90,
    reservaElevenLabsBRL: 10.00,
    lucroAppBRL: 9.90,
  },
  livro: {
    id: 'livro',
    nome: 'Pacote Livro (30.000 caracteres)',
    creditos: 30000,
    precoBRL: 49.90,
    reservaElevenLabsBRL: 28.00,
    lucroAppBRL: 21.90,
  },
  autor: {
    id: 'autor',
    nome: 'Pacote Autor (70.000 caracteres)',
    creditos: 70000,
    precoBRL: 99.90,
    reservaElevenLabsBRL: 62.00,
    lucroAppBRL: 37.90,
  },
};