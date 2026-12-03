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
    nome: 'Pacote Leitor (30.000 caracteres)',
    creditos: 3000,
    precoBRL: 1.00,
    reservaElevenLabsBRL: 5.00,
    lucroAppBRL: 14.90,
  },
  livro: {
    id: 'livro',
    nome: 'Pacote Livro (100.000 caracteres)',
    creditos: 100000,
    precoBRL: 49.90,
    reservaElevenLabsBRL: 15.00,
    lucroAppBRL: 34.90,
  },
  autor: {
    id: 'autor',
    nome: 'Pacote Autor (250.000 caracteres)',
    creditos: 250000,
    precoBRL: 99.90,
    reservaElevenLabsBRL: 35.00,
    lucroAppBRL: 64.90,
  },
};