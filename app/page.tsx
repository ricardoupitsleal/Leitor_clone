'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { extrairParagrafos } from '@/lib/bookParser';
import { supabase } from '@/lib/supabase';
import { PACOTES_CREDITOS } from '@/lib/pacotes';

const VOZES_PRONTAS = [
  { id: 'pNInz6obpgDQGcFmaJgB', nome: 'Adam (Masculina — Grave e Narrativa)' },
  { id: 'EXAVITQu4vr4xnSDxMaL', nome: 'Sarah (Feminina — Suave e Clara)' },
  { id: 'TX3LPaxmHKxFdv7VOQHJ', nome: 'Liam (Masculina — Jovem e Dinâmica)' },
  { id: 'XB0fDUnXU5powFXDhCwa', nome: 'Charlotte (Feminina — Expressiva)' },
];

export default function LeitorCloneApp() {
  const [userEmail, setUserEmail] = useState<string>('');
  const [userId, setUserId] = useState<string>('');
  const [accessToken, setAccessToken] = useState<string>('');
  const [saldoCreditos, setSaldoCreditos] = useState<number>(0);
  const [emailLogin, setEmailLogin] = useState<string>('');
  const [senhaLogin, setSenhaLogin] = useState<string>('');
  const [statusAuth, setStatusAuth] = useState<string>('');
  const [carregandoAuth, setCarregandoAuth] = useState<boolean>(false);
  const [mostrarPainelRecarga, setMostrarPainelRecarga] = useState<boolean>(false);
  const [comprandoPacote, setComprandoPacote] = useState<string>('');

  const [adminEleven, setAdminEleven] = useState<{
    disponivelEleven: number;
    comprometidoClientes: number;
    margemLivreReal: number;
  } | null>(null);

  const carregarSaldoAdminEleven = useCallback(async () => {
    try {
      const sessionData = supabase ? (await supabase.auth.getSession()).data : null;
      const token = sessionData?.session?.access_token || accessToken;
      const email = (sessionData?.session?.user?.email || userEmail || '').toLowerCase();

      if (!token || email !== 'ricardoupitsleal@gmail.com') return;

      const res = await fetch('/api/admin/saldo-eleven', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setAdminEleven(json);
      }
    } catch {
      // ignora silenciosamente caso não seja admin
    }
  }, [accessToken, userEmail]);

  useEffect(() => {
    if (userEmail?.toLowerCase() === 'ricardoupitsleal@gmail.com') {
      carregarSaldoAdminEleven();
    }
  }, [userEmail, carregarSaldoAdminEleven]);
  const [gravando, setGravando] = useState(false);
  const [statusVoz, setStatusVoz] = useState('Selecione uma voz pronta ou clone a sua.');
  const [voiceId, setVoiceId] = useState<string>('');

  const [paragrafos, setParagrafos] = useState<string[]>([]);
  const [indiceAtual, setIndiceAtual] = useState(0);
  const [lendo, setLendo] = useState(false);
  const [carregandoLivro, setCarregandoLivro] = useState(false);
  const [nomeLivro, setNomeLivro] = useState<string>('');
  const [erroUpload, setErroUpload] = useState<string>('');
  const [exportandoCompleto, setExportandoCompleto] = useState<string>('');
  const [textoColado, setTextoColado] = useState<string>('');
  const [usarVozGratuita, setUsarVozGratuita] = useState<boolean>(true);
  const [velocidadeFala, setVelocidadeFala] = useState<number>(1.0);
  const [vozesNativas, setVozesNativas] = useState<SpeechSynthesisVoice[]>([]);
  const [vozNativaSelecionada, setVozNativaSelecionada] = useState<string>('');
  const [traduzindo, setTraduzindo] = useState<boolean>(false);
  const [idiomaDestino, setIdiomaDestino] = useState<string>('pt');

  const [modoCinema, setModoCinema] = useState<boolean>(false);
  const [mostrarPerguntaCinema, setMostrarPerguntaCinema] = useState<boolean>(false);
  const [climaAtual, setClimaAtual] = useState<string>('');

  const [elencoVozes, setElencoVozes] = useState<Record<string, string>>({});
  const [mostrarPainelElenco, setMostrarPainelElenco] = useState<boolean>(false);
  const [detectandoPersonagens, setDetectandoPersonagens] = useState<boolean>(false);
  const [novoPersonagem, setNovoPersonagem] = useState<string>('');
  const [personagemFalando, setPersonagemFalando] = useState<string>('');
  const [vozesDisponiveis, setVozesDisponiveis] = useState(VOZES_PRONTAS);

  useEffect(() => {
    fetch('/api/voices')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.vozes) && data.vozes.length > 0) {
          const mapeadas = data.vozes.map((v: { voice_id: string; name: string; category?: string }) => ({
            id: v.voice_id,
            nome: v.category === 'cloned' ? `${v.name} (Clonada)` : v.name,
          }));
          setVozesDisponiveis(mapeadas);
        }
      })
      .catch((err) => console.warn('Erro ao carregar vozes ElevenLabs:', err));
  }, []);
  const cacheSegmentosRef = useRef(new Map());

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioAtualRef = useRef<HTMLAudioElement | null>(null);
  const cacheAudiosRef = useRef(new Map());
  const lendoRef = useRef(false);
  const modoCinemaRef = useRef(false);

  useEffect(() => {
    modoCinemaRef.current = modoCinema;
  }, [modoCinema]);

  const buscarSaldoUsuario = useCallback(async (uid: string) => {
    if (!supabase || !uid) return;
    const { data } = await supabase
      .from('carteiras_creditos')
      .select('saldo_creditos')
      .eq('user_id', uid)
      .maybeSingle();

    setSaldoCreditos(data?.saldo_creditos ?? 0);
  }, []);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUserId(session.user.id);
        setUserEmail(session.user.email || '');
        setAccessToken(session.access_token);
        buscarSaldoUsuario(session.user.id);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserId(session.user.id);
        setUserEmail(session.user.email || '');
        setAccessToken(session.access_token);
        buscarSaldoUsuario(session.user.id);
      } else {
        setUserId('');
        setUserEmail('');
        setAccessToken('');
        setSaldoCreditos(0);
      }
    });

    return () => subscription.unsubscribe();
  }, [buscarSaldoUsuario]);

  const entrarOuCadastrar = async (modo: 'login' | 'cadastro') => {
    if (!supabase || !emailLogin.trim() || !senhaLogin.trim()) {
      setStatusAuth('Preencha e-mail e senha.');
      return;
    }
    setCarregandoAuth(true);
    setStatusAuth('');
    try {
      if (modo === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailLogin.trim(),
          password: senhaLogin,
        });
        if (error) throw error;
        setStatusAuth('Sessão iniciada com sucesso.');
      } else {
        const { error } = await supabase.auth.signUp({
          email: emailLogin.trim(),
          password: senhaLogin,
        });
        if (error) throw error;
        setStatusAuth('Conta criada! Se pedir confirmação, veja o seu e-mail.');
      }
    } catch (err: any) {
      setStatusAuth(err?.message || 'Erro de autenticação.');
    } finally {
      setCarregandoAuth(false);
    }
  };

  const terminarSessao = async () => {
    pararLeitura();
    setUsarVozGratuita(true);
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  const comprarPacote = async (pacoteId: string) => {
    if (!accessToken) {
      alert('Faça login primeiro para recarregar créditos.');
      return;
    }
    setComprandoPacote(pacoteId);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ pacoteId }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) {
        alert(data.error || 'Não foi possível iniciar o pagamento.');
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch {
      alert('Erro ao conectar ao checkout.');
    } finally {
      setComprandoPacote('');
    }
  };

  const chamarElevenLabsComCredito = async (
    texto: string,
    vozAlvo: string,
    stability = 0.5,
    style = 0.0
  ): Promise<Blob | null> => {
    if (!accessToken) {
      alert('Faça login para usar as vozes ElevenLabs. Voltando para a Voz Gratuita.');
      setUsarVozGratuita(true);
      return null;
    }

    const res = await fetch('/api/speak', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        text: texto,
        voiceId: vozAlvo,
        stability,
        style,
      }),
    });

    const saldoHeader = res.headers.get('X-Saldo-Creditos');
    if (saldoHeader !== null) {
      setSaldoCreditos(Number(saldoHeader));
    }

    if (res.status === 402) {
      const dadosErro = await res.json().catch(() => ({}));
      if (typeof dadosErro.saldoAtual === 'number') {
        setSaldoCreditos(dadosErro.saldoAtual);
      }
      setUsarVozGratuita(true);
      setMostrarPainelRecarga(true);
      alert(dadosErro.error || 'Seus créditos acabaram. Voltando para a Voz Gratuita.');
      return null;
    }

    if (!res.ok) {
      alert('Erro ao gerar áudio na ElevenLabs.');
      return null;
    }

    if (userId) {
      buscarSaldoUsuario(userId);
    }

    return await res.blob();
  };

  useEffect(() => {
    const vozSalva = localStorage.getItem('leitor_clone_voice_id');
    const primeiraVoz = VOZES_PRONTAS.at(0);

    if (vozSalva) {
      setVoiceId(vozSalva);
      setStatusVoz('Voz carregada e pronta para leitura!');
    } else if (primeiraVoz) {
      setVoiceId(primeiraVoz.id);
      setStatusVoz(`Usando voz pronta: ${primeiraVoz.nome}`);
    }
  }, []);

  useEffect(() => {
    const livroSalvo = localStorage.getItem('leitor_clone_livro');
    if (livroSalvo) {
      try {
        const dados = JSON.parse(livroSalvo);
        if (dados.paragrafos?.length > 0) {
          setNomeLivro(dados.nome || 'Livro Salvo');
          setParagrafos(dados.paragrafos);
          setIndiceAtual(dados.indice || 0);
        }
      } catch (e) {
        console.error('Erro ao restaurar livro salvo', e);
      }
    }
  }, []);

  useEffect(() => {
    if (paragrafos.length > 0) {
      try {
        const payload = JSON.stringify({ nome: nomeLivro, paragrafos, indice: indiceAtual });
        if (payload.length < 300000) {
          localStorage.setItem('leitor_clone_livro', payload);
        }
      } catch {
        // Ignora limite de armazenamento
      }
    }
  }, [paragrafos, indiceAtual, nomeLivro]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const carregarVozesNativas = () => {
  const todas = window.speechSynthesis.getVoices();
  const vistas = new Set<string>();

  // Prioriza vozes em português, mas também inclui vozes masculinas/multilíngues (ex: Daniel, Felipe, Joaquim, Eddy, Reed, Rocko) caso o aparelho só tenha vozes femininas em PT
  const filtradas = todas.filter((v) => {
    const lang = (v.lang || '').toLowerCase();
    const nome = (v.name || '').toLowerCase();
    const ehPt = lang.startsWith('pt');
    const ehMasculinaConhecida =
      nome.includes('felipe') ||
      nome.includes('joaquim') ||
      nome.includes('daniel') ||
      nome.includes('eddy') ||
      nome.includes('reed') ||
      nome.includes('rocko') ||
      nome.includes('grandpa') ||
      nome.includes('male');

    if (!ehPt && !ehMasculinaConhecida) return false;
    if (vistas.has(v.name)) return false;
    vistas.add(v.name);
    return true;
  });

  setVozesNativas(filtradas.length > 0 ? filtradas : todas);
};

    carregarVozesNativas();
    window.speechSynthesis.onvoiceschanged = carregarVozesNativas;
  }, [vozNativaSelecionada]);

  const selecionarVozPronta = (novoId: string) => {
    pararLeitura();
    cacheAudiosRef.current.clear();
    setVoiceId(novoId);
    localStorage.setItem('leitor_clone_voice_id', novoId);
    const encontrada = VOZES_PRONTAS.find((v) => v.id === novoId);
    setStatusVoz(encontrada ? `Voz selecionada: ${encontrada.nome}` : 'Voz personalizada ativa.');
  };

  const iniciarGravacao = async () => {
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusVoz(
        window.isSecureContext
          ? 'Erro: Este navegador não suporta captura de microfone. Abra no Safari ou Chrome.'
          : 'Erro: No iPhone, o microfone exige HTTPS neste endereço. Use o link HTTPS ou ative o microfone nos ajustes do navegador.'
      );
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mediaRecorder = new MediaRecorder(stream);
    mediaRecorderRef.current = mediaRecorder;
    chunksRef.current = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    mediaRecorder.onstop = enviarParaClonagem;
    mediaRecorder.start();
    setGravando(true);
    setStatusVoz('Gravando... Leia por ~15 segundos e clique em Parar.');
  } catch (err: any) {
    if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
      setStatusVoz(
        'Erro: Microfone bloqueado. No iPhone, vá em Ajustes > Safari (ou Chrome) > Microfone e ative a permissão.'
      );
    } else if (!window.isSecureContext) {
      setStatusVoz(
        'Erro: O iPhone bloqueou o microfone por estar em HTTP. Acesse via HTTPS para liberar o pedido do microfone.'
      );
    } else {
      setStatusVoz('Erro: Não foi possível acessar o microfone. Feche outros apps com áudio e tente de novo.');
    }
  }
};

  const pararGravacao = () => {
    mediaRecorderRef.current?.stop();
    setGravando(false);
    setStatusVoz('Processando clone de voz...');
  };

  const enviarParaClonagem = async () => {
    const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });

    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    reader.onloadend = async () => {
      const base64Completo = reader.result as string;
      const audioBase64 = base64Completo.split(',').at(1);

      const res = await fetch('/api/clone', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ audioBase64, name: 'Voz Leitor Clone' }),
      });

      const data = await res.json();

      if (data.voice_id) {
        pararLeitura();
        cacheAudiosRef.current.clear();
        setVoiceId(data.voice_id);
        localStorage.setItem('leitor_clone_voice_id', data.voice_id);
        setStatusVoz(`Voz clonada e salva! (ID: ${data.voice_id})`);

        if (supabase) {
          await supabase.from('vozes_clonadas').insert({
            nome: 'Voz Principal',
            voice_id: data.voice_id,
          });
        }
      } else {
        setStatusVoz(`Erro na clonagem: ${data.error}`);
      }
    };
  };
  const handleUploadLivro = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;

    pararLeitura();
    cacheAudiosRef.current.clear();
    setCarregandoLivro(true);
    setErroUpload(`⏳ Lendo "${file.name}" (${Math.round(file.size / 1024)} KB)...`);

    setClimaAtual('');
    setNomeLivro(file.name);

    try {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      let lista: string[] = [];

      if (isMobile && file.name.toLowerCase().endsWith('.pdf')) {
        const buffer = await file.arrayBuffer();
        const res = await fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/pdf' },
          body: buffer,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao ler PDF');
        lista = data.paragrafos;
      } else {
        lista = await extrairParagrafos(file);
      }

      if (!lista || lista.length === 0) {
        throw new Error('Nenhum texto legível encontrado neste arquivo.');
      }

      setParagrafos(lista);
      setIndiceAtual(0);
      setErroUpload('');
      setMostrarPerguntaCinema(true);
    } catch (err: any) {
      setErroUpload(`❌ ${err?.message || 'Erro ao carregar o arquivo.'}`);
    } finally {
      setCarregandoLivro(false);
    }
  };

  const escolherModoLeitura = (ativarCinema: boolean) => {
    pararLeitura();
    cacheAudiosRef.current.clear();
    setModoCinema(ativarCinema);
    modoCinemaRef.current = ativarCinema;
    setMostrarPerguntaCinema(false);
    setClimaAtual(ativarCinema ? 'Cinematográfico Ativo' : 'Leitura Padrão');
  };

  const obterAudioItem = async (indice: number): Promise<{ url: string; clima: string } | null> => {
    const textoOriginal = paragrafos.at(indice);
    if (!voiceId || !textoOriginal) return null;

    const usaCinema = modoCinemaRef.current;
    const chaveCache = `${indice}_${usaCinema ? 'cinema' : 'padrao'}`;

    if (cacheAudiosRef.current.has(chaveCache)) {
      return cacheAudiosRef.current.get(chaveCache)!;
    }

    let textoParaFalar = textoOriginal;
    let stability = 0.5;
    let style = 0.0;
    let clima = 'Padrão';

    if (usaCinema) {
      try {
        const cinemaRes = await fetch('/api/cinema', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: textoOriginal }),
        });
        if (cinemaRes.ok) {
          const direcao = await cinemaRes.json();
          if (direcao.directedText) textoParaFalar = direcao.directedText;
          stability = direcao.stability;
          style = direcao.style;
          clima = direcao.clima;
        }
      } catch {
        // Segue com o texto original
      }
    }

    const blob = await chamarElevenLabsComCredito(textoParaFalar, voiceId, stability, style);
    if (!blob) {
      pararLeitura();
      return null;
    }

    const url = URL.createObjectURL(blob);
    const resultado = { url, clima };
    cacheAudiosRef.current.set(chaveCache, resultado);
    return resultado;
  };

   const limparVisualTexto = (txt: string) =>
  String(txt || '')
    .replace(/\s+([,.;:!?)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const detectarPersonagensIA = async () => {
    alert('Parágrafos: ' + paragrafos.length);
    if (paragrafos.length === 0 || detectandoPersonagens) return;
      setDetectandoPersonagens(true);
    try {
      const amostraTexto = paragrafos.slice(0, 60).join('\n\n');
      const res = await fetch('/api/personagens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'detectar', texto: amostraTexto }),
      });
      const data = await res.json();
      if (Array.isArray(data.personagens)) {
        setElencoVozes((prev) => {
          const atualizado = { ...prev };
          data.personagens.forEach((p: { nome: string; genero?: string }) => {
            if (p.nome && !atualizado[p.nome]) {
              atualizado[p.nome] =
                p.genero === 'F' ? 'EXAVITQu4vr4xnSDxMaL' : 'TX3LPaxmHKxFdv7VOQHJ';
            }
          });
          return atualizado;
        });
        setMostrarPainelElenco(true);
      }
    } catch {
      alert('Não foi possível detectar personagens agora.');
    } finally {
      setDetectandoPersonagens(false);
    }
  };

  const adicionarPersonagemManual = () => {
    const nomeLimpo = novoPersonagem.trim();
    if (!nomeLimpo) return;
    setElencoVozes((prev) => ({
      ...prev,
      [nomeLimpo]: prev[nomeLimpo] || 'EXAVITQu4vr4xnSDxMaL',
    }));
    setNovoPersonagem('');
  };

  const obterSegmentosParagrafo = async (indice: number) => {
    const textoOriginal = paragrafos[indice];
    const nomesElenco = Object.keys(elencoVozes);

    if (nomesElenco.length === 0) {
      return [{ personagem: 'Narrador', texto: textoOriginal }];
    }

    if (cacheSegmentosRef.current.has(indice)) {
      return cacheSegmentosRef.current.get(indice)!;
    }

    try {
      const res = await fetch('/api/personagens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'segmentar',
          texto: textoOriginal,
          elenco: nomesElenco,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.falas) && data.falas.length > 0) {
        cacheSegmentosRef.current.set(indice, data.falas);
        return data.falas;
      }
    } catch {
      // Segue com leitura direta
    }

    return [{ personagem: 'Narrador', texto: textoOriginal }];
  };

  const tocarParagrafo = async (indice: number) => {
    if (!lendoRef.current || indice >= paragrafos.length) {
      setPersonagemFalando('');
      pararLeitura();
      return;
    }

    setIndiceAtual(indice);
    const el = document.getElementById(`paragrafo-${indice}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const segmentos = await obterSegmentosParagrafo(indice);
    if (!lendoRef.current) return;

    for (let s = 0; s < segmentos.length; s++) {
      if (!lendoRef.current) return;
      const falaItem = segmentos[s];
      setPersonagemFalando(falaItem.personagem);

      if (usarVozGratuita && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        await new Promise<void>((resolve) => {
          window.speechSynthesis.cancel();
          window.speechSynthesis.resume();

          const fala = new SpeechSynthesisUtterance(falaItem.texto);
          fala.lang = 'pt-BR';
          fala.rate = velocidadeFala;

const vozIdElenco = elencoVozes[falaItem.personagem];
        const vozesDisponiveis = window.speechSynthesis.getVoices();
        const vozesPT = vozesDisponiveis.filter((v) => v.lang.toLowerCase().includes('pt'));
        const vozesFemNativas = vozesPT.filter((v) =>
          /francisca|maria|luciana|joana|thalita|vitória|camila|female|mulher/i.test(v.name)
        );
        const vozesMascNativas = vozesPT.filter((v) =>
          /antonio|daniel|felipe|ricardo|joaquim|male|homem/i.test(v.name)
        );

        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const nomePersLower = (falaItem.personagem || '').toLowerCase();
        const ehPersonagemMasculino =
          falaItem.personagem === 'Narrador' ||
          /mateus|arnaldo|julian|pai|homem|senhor|capitão|comandante/i.test(nomePersLower);

        // Prioriza a voz nativa escolhida no seletor para aquela personagem
        const vozEscolhida =
          vozesDisponiveis.find((v) => v.name === vozIdElenco) ||
          (falaItem.personagem === 'Narrador'
            ? vozesPT.find((v) => v.name === vozNativaSelecionada)
            : undefined);

        if (vozEscolhida) {
          fala.voice = vozEscolhida;
        } else if (!isIOS) {
          if (ehPersonagemMasculino && vozesMascNativas.length > 0) {
            fala.voice = vozesMascNativas[0];
          } else if (!ehPersonagemMasculino && vozesFemNativas.length > 0) {
            fala.voice = vozesFemNativas[0];
          } else if (vozesPT.length > 0) {
            fala.voice = vozesPT[0];
          }
        }

        // Ajusta o timbre (pitch) para dar voz grave aos personagens masculinos quando só há vozes femininas disponíveis
        const nomeVozAtual = fala.voice?.name || vozIdElenco || '';
        const vozAtualEhFeminina =
          /francisca|maria|luciana|joana|thalita|vitória|camila|female|mulher/i.test(nomeVozAtual) ||
          vozIdElenco === 'EXAVITQu4vr4xnSDxMaL' ||
          vozIdElenco === 'XB0fDUnXU5powFXDhCwa';

        if (ehPersonagemMasculino && vozAtualEhFeminina) {
          fala.pitch = 0.78;
          fala.rate = velocidadeFala * 0.94;
        } else if (falaItem.personagem === 'Narrador') {
          fala.pitch = 1.0;
          fala.rate = velocidadeFala;
        } else {
          fala.pitch = 1.06;
          fala.rate = velocidadeFala * 1.02;
        }

          fala.onend = () => resolve();
          fala.onerror = () => resolve();
          window.speechSynthesis.speak(fala);
        });
        continue;
      }

      const vozDoPersonagem = elencoVozes[falaItem.personagem] || voiceId;
      const blob = await chamarElevenLabsComCredito(
        falaItem.texto,
        vozDoPersonagem,
        modoCinemaRef.current ? 0.45 : 0.5,
        modoCinemaRef.current ? 0.35 : 0.0
      );

      if (!blob || !lendoRef.current) {
        if (!blob) pararLeitura();
        return;
      }
const url = URL.createObjectURL(blob);
      await new Promise<void>((resolve) => {
        const audio = audioAtualRef.current ?? new Audio();
        audioAtualRef.current = audio;
        audio.pause();
        audio.src = url;
        audio.playbackRate = velocidadeFala;
        audio.load();
        audio.onended = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.play().catch(() => {
          URL.revokeObjectURL(url);
          resolve();
        });
      });
    }

    setPersonagemFalando('');
    if (lendoRef.current) {
      tocarParagrafo(indice + 1);
    }
  };

  const iniciarLeitura = () => {
    if ((!usarVozGratuita && !voiceId) || paragrafos.length === 0) return;
    if (typeof Audio !== 'undefined' && !audioAtualRef.current) {
  audioAtualRef.current = new Audio();
}
    setMostrarPerguntaCinema(false);
    setLendo(true);
    lendoRef.current = true;
    tocarParagrafo(indiceAtual);
  };

  const pararLeitura = () => {
    setLendo(false);
    lendoRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioAtualRef.current) {
      audioAtualRef.current.pause();
      audioAtualRef.current = null;
    }
  };

  const baixarAudioAtual = async () => {
    const item = await obterAudioItem(indiceAtual);
    if (!item?.url) return;

    const link = document.createElement('a');
    link.href = item.url;
    link.download = `paragrafo-${indiceAtual + 1}${modoCinema ? '-cinema' : ''}.mp3`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const baixarLivroCompletoMP3 = async () => {
    if (!voiceId || paragrafos.length === 0 || exportandoCompleto) return;

    try {
      const blobs: Blob[] = [];
      for (let i = 0; i < paragrafos.length; i++) {
        setExportandoCompleto(`Gerando ${i + 1}/${paragrafos.length}...`);
        const item = await obterAudioItem(i);
        if (item?.url) {
          const res = await fetch(item.url);
          const blob = await res.blob();
          blobs.push(blob);
        }
      }

      if (blobs.length > 0) {
        const mp3Final = new Blob(blobs, { type: 'audio/mpeg' });
        const urlFinal = URL.createObjectURL(mp3Final);
        const link = document.createElement('a');
        link.href = urlFinal;
        link.download = `${nomeLivro ? nomeLivro.replace(/\.[^/.]+$/, '') : 'audiolivro'}-completo.mp3`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(urlFinal);
      }
    } finally {
      setExportandoCompleto('');
    }
  };

  const carregarTextoColado = () => {
    if (!textoColado.trim()) return;

    pararLeitura();
    cacheAudiosRef.current.clear();

    const listaParagrafos = textoColado
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    if (listaParagrafos.length > 0) {
      setNomeLivro('Texto Colado');
      setParagrafos(listaParagrafos);
      setIndiceAtual(0);
    }
  };

  const traduzirTextoColado = async () => {
    if (!textoColado.trim() || traduzindo) return;
    setTraduzindo(true);
    try {
      const res = await fetch('/api/traduzir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: textoColado, idiomaDestino }),
      });
      const data = await res.json();
      if (data.textoTraduzido) {
        setTextoColado(data.textoTraduzido);
      }
    } catch {
      alert('Não foi possível traduzir o texto agora.');
    } finally {
      setTraduzindo(false);
    }
  };

  return (
    <main className="max-w-3xl mx-auto p-6 space-y-6 font-sans">
      <h1 className="text-2xl font-bold">Leitor Clone — Leitura de Livros com IA</h1>

      <section className="p-4 border border-amber-500/40 rounded-lg bg-gray-900 text-white space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-amber-400 font-semibold">
              Carteira de Créditos (Vozes ElevenLabs)
            </p>
            {userEmail ? (
              <p className="text-sm text-gray-200 mt-0.5">
                Conta: <strong>{userEmail}</strong> • Saldo:{' '}
                <strong className="text-emerald-400">
                  {saldoCreditos.toLocaleString('pt-BR')} créditos
                </strong>
              </p>
            ) : (
              <p className="text-xs text-gray-300 mt-0.5">
                A Voz Gratuita funciona sem login. Faça login para comprar e usar créditos ElevenLabs.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userEmail && (
              <>
                <button
                  type="button"
                  onClick={() => setMostrarPainelRecarga(!mostrarPainelRecarga)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded"
                >
                  💳 Recarregar Créditos
                </button>
                <button
                  type="button"
                  onClick={terminarSessao}
                  className="px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs rounded border border-gray-600"
                >
                  Sair
                </button>
              </>
            )}
          </div>
        </div>

        {!userEmail && (
          <div className="pt-2 border-t border-gray-800 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="email"
                value={emailLogin}
                onChange={(e) => setEmailLogin(e.target.value)}
                placeholder="Seu e-mail"
                className="bg-gray-950 text-white border border-gray-700 rounded px-3 py-2 text-xs"
              />
              <input
                type="password"
                value={senhaLogin}
                onChange={(e) => setSenhaLogin(e.target.value)}
                placeholder="Sua senha"
                className="bg-gray-950 text-white border border-gray-700 rounded px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={carregandoAuth}
                onClick={() => entrarOuCadastrar('login')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded disabled:opacity-50"
              >
                {carregandoAuth ? 'Aguarde...' : 'Entrar'}
              </button>
              <button
                type="button"
                disabled={carregandoAuth}
                onClick={() => entrarOuCadastrar('cadastro')}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-medium rounded border border-gray-600 disabled:opacity-50"
              >
                Criar Conta
              </button>
              {statusAuth && <span className="text-xs text-amber-300">{statusAuth}</span>}
            </div>
          </div>
        )}

        {userEmail && mostrarPainelRecarga && (
          <div className="pt-3 border-t border-gray-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {Object.values(PACOTES_CREDITOS).map((pacote) => (
              <div
                key={pacote.id}
                className="p-3 rounded-lg bg-gray-950 border border-gray-700 flex flex-col justify-between space-y-2"
              >
                <div>
                  <p className="text-xs font-bold text-white">{pacote.nome}</p>
                  <p className="text-sm font-bold text-emerald-400 mt-1">
                    R$ {pacote.precoBRL.toFixed(2).replace('.', ',')}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {pacote.creditos.toLocaleString('pt-BR')} caracteres ElevenLabs
                  </p>
                </div>
                <button
                  type="button"
                  disabled={comprandoPacote === pacote.id}
                  onClick={() => comprarPacote(pacote.id)}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded disabled:opacity-50"
                >
                  {comprandoPacote === pacote.id ? 'Abrindo...' : 'Comprar (Pix / Cartão)'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
{userEmail?.toLowerCase() === 'ricardoupitsleal@gmail.com' && (
        <div className="w-full max-w-3xl mx-auto mb-6 p-4 rounded-xl border border-indigo-500/40 bg-indigo-950/30 text-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="font-semibold text-indigo-300 uppercase tracking-wider text-xs">
              Painel Admin — Capacidade ElevenLabs
            </span>
            <button
              type="button"
              onClick={carregarSaldoAdminEleven}
              className="text-xs px-2.5 py-1 rounded bg-indigo-600/40 hover:bg-indigo-600/60 text-indigo-100 transition"
            >
              Atualizar
            </button>
          </div>

          {adminEleven ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                <div className="text-xs text-zinc-400">Disponível na ElevenLabs</div>
                <div className="text-base font-bold text-white mt-0.5">
                  {adminEleven.disponivelEleven.toLocaleString('pt-BR')} chars
                </div>
              </div>

              <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                <div className="text-xs text-zinc-400">Vendido aos Clientes</div>
                <div className="text-base font-bold text-amber-400 mt-0.5">
                  {adminEleven.comprometidoClientes.toLocaleString('pt-BR')} chars
                </div>
              </div>

              <div className="p-3 rounded-lg bg-black/40 border border-white/10">
                <div className="text-xs text-zinc-400">Margem Livre Real</div>
                <div
                  className={`text-base font-bold mt-0.5 ${
                    adminEleven.margemLivreReal > 50000
                      ? 'text-emerald-400'
                      : adminEleven.margemLivreReal > 0
                      ? 'text-amber-400'
                      : 'text-red-400'
                  }`}
                >
                  {adminEleven.margemLivreReal.toLocaleString('pt-BR')} chars
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-zinc-400">
              A carregar saldo da ElevenLabs... (clique em Atualizar se demorar)
            </div>
          )}
        </div>
      )}
      <section className="p-4 border rounded-lg bg-gray-50 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-sm uppercase text-gray-500">1. Escolha a Voz da Leitura</h2>
            <p className="text-sm text-gray-800 mt-1">{statusVoz}</p>
          </div>

          {!gravando ? (
            <button
              onClick={iniciarGravacao}
              className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 shrink-0"
            >
              Clonar Minha Voz
            </button>
          ) : (
            <button
              onClick={pararGravacao}
              className="px-4 py-2 bg-red-600 text-white text-sm rounded animate-pulse shrink-0"
            >
              Parar Gravação
            </button>
          )}
        </div>

        <div className="pt-2 border-t border-gray-200">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Selecionar Voz Pronta (ElevenLabs):
          </label>
          <select
            value={VOZES_PRONTAS.some((v) => v.id === voiceId) ? voiceId : ''}
            onChange={(e) => selecionarVozPronta(e.target.value)}
            className="w-full p-2 border rounded bg-white text-sm text-gray-800"
          >
            {!VOZES_PRONTAS.some((v) => v.id === voiceId) && voiceId && (
              <option value="">Voz Clonada Personalizada ({voiceId})</option>
            )}
            {VOZES_PRONTAS.map((voz) => (
              <option key={voz.id} value={voz.id}>
                {voz.nome}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="p-4 border rounded-lg space-y-3">
        <h2 className="font-semibold text-sm uppercase text-gray-500">2. Importar Livro (.PDF ou .EPUB)</h2>
        <div className="space-y-2">
          <input
            type="file"
            onChange={handleUploadLivro}
            className="block w-full text-sm text-gray-300 file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700"
          />
          {nomeLivro && (
            <p className="text-xs text-gray-400 truncate">
              Arquivo: {nomeLivro}
            </p>
          )}
        </div>

        {carregandoLivro && <p className="text-sm text-blue-600">Extraindo capítulos e parágrafos...</p>}
        {erroUpload && (
          <p className="mt-2 p-3 rounded-lg bg-red-950/80 border border-red-500 text-red-200 text-sm">
            {erroUpload}
          </p>
        )}

        <div className="pt-3 border-t border-gray-200 space-y-2">
          <label className="block text-xs font-medium text-gray-600">
            Ou cole seu texto diretamente abaixo:
          </label>
          <textarea
            rows={4}
            value={textoColado}
            onChange={(e) => setTextoColado(e.target.value)}
            placeholder="Cole aqui um capítulo, cena ou rascunho para ouvir..."
            className="w-full p-2.5 border border-gray-300 rounded text-sm text-white bg-gray-900 focus:outline-none focus:border-indigo-500"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={carregarTextoColado}
              disabled={!textoColado.trim()}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded disabled:opacity-40"
            >
              📝 Carregar Texto Colado
            </button>

            <select
              value={idiomaDestino}
              onChange={(e) => setIdiomaDestino(e.target.value)}
              className="bg-gray-800 text-gray-200 border border-gray-600 rounded px-2.5 py-2 text-xs"
              title="Idioma de destino"
            >
              <option value="pt">🇧🇷 Português</option>
              <option value="en">🇺🇸 Inglês</option>
              <option value="es">🇪🇸 Espanhol</option>
              <option value="fr">🇫🇷 Francês</option>
            </select>

            <button
              onClick={traduzirTextoColado}
              disabled={!textoColado.trim() || traduzindo}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium rounded disabled:opacity-40"
            >
              {traduzindo ? '⏳ Traduzindo...' : '🌐 Traduzir Texto'}
            </button>
          </div>
        </div>
      </section>

      {mostrarPerguntaCinema && paragrafos.length > 0 && (
        <section className="p-5 border-2 border-purple-400 rounded-xl bg-purple-50 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-xl">🎬</span>
            <h3 className="font-bold text-purple-950 text-base">
              Gostaria que a IA ativasse a Leitura Cinematográfica?
            </h3>
          </div>
          <p className="text-sm text-purple-900 leading-relaxed">
            <strong>Toda a escrita original do livro será mantida 100% intacta.</strong> A inteligência artificial
            apenas analisará o clima de cada cena para adicionar pausas dramáticas, suspense e entonação teatral na narração.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              onClick={() => escolherModoLeitura(true)}
              className="px-4 py-2 bg-purple-700 text-white text-sm font-medium rounded-lg hover:bg-purple-800"
            >
              🎬 Sim, ativar Leitura Cinematográfica
            </button>
            <button
              onClick={() => escolherModoLeitura(false)}
              className="px-4 py-2 bg-white border border-gray-300 text-gray-800 text-sm font-medium rounded-lg hover:bg-gray-100"
            >
              Não, manter leitura padrão
            </button>
          </div>
        </section>
      )}

      {paragrafos.length > 0 && (
        <section className="p-3 sm:p-4 border rounded-lg space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-gray-700 pb-3">
            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
              <span className="shrink-0">Parágrafo</span>
              <select
                value={indiceAtual}
                onChange={(e) => {
                  pararLeitura();
                  setIndiceAtual(Number(e.target.value));
                }}
                className="bg-gray-800 text-white border border-gray-600 rounded px-2 py-1 text-sm max-w-[175px] sm:max-w-[230px]"
              >
                {paragrafos.map((p, idx) => (
                  <option key={idx} value={idx}>
                    {idx + 1} — {p.slice(0, 28)}...
                  </option>
                ))}
              </select>
              <span className="shrink-0 text-gray-400">de {paragrafos.length}</span>
            </div>

            {climaAtual && (
              <span
                className={`self-start sm:self-auto inline-flex items-center whitespace-nowrap text-xs px-3 py-1 rounded-full font-medium ${
                  modoCinema
                    ? 'bg-purple-100 text-purple-900'
                    : 'bg-gray-200 text-gray-800'
                }`}
              >
                {modoCinema ? `🎬 ${climaAtual}` : '📖 Leitura Padrão'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              onClick={() => escolherModoLeitura(!modoCinema)}
              className="px-3 py-2 border border-gray-600 rounded text-xs font-medium text-gray-200 hover:bg-gray-800 truncate"
            >
              {modoCinema ? 'Mudar p/ Padrão' : '🎬 Ativar Cinema'}
            </button>

            <button
             onClick={() => {
  pararLeitura();
  const proximoEstado = !usarVozGratuita;
  setUsarVozGratuita(proximoEstado);
  if (proximoEstado) {
    setVoiceId('');
  }
}}
              className={`px-3 py-2 border rounded text-xs font-medium truncate ${
                usarVozGratuita
                  ? 'bg-emerald-900/50 border-emerald-500 text-emerald-200'
                  : 'border-gray-600 text-gray-200 hover:bg-gray-800'
              }`}
            >
              {usarVozGratuita ? '🆓 Voz Gratuita' : '🎙️ Voz ElevenLabs'}
            </button>

            {usarVozGratuita && vozesNativas.length > 0 && (
              <select
                value={vozNativaSelecionada}
                onChange={(e) => {
                  pararLeitura();
                  setVozNativaSelecionada(e.target.value);
                }}
                className="col-span-2 sm:col-span-1 bg-gray-800 text-gray-200 border border-gray-600 rounded px-2.5 py-2 text-xs truncate sm:max-w-[180px]"
              >
                {vozesNativas.map((voz, idx) => (
                  <option key={`${voz.name}-${idx}`} value={voz.name}>
                    {voz.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={velocidadeFala}
              onChange={(e) => {
                const novaVel = Number(e.target.value);
                setVelocidadeFala(novaVel);
                if (audioAtualRef.current) {
                  audioAtualRef.current.playbackRate = novaVel;
                }
              }}
              className="bg-gray-800 text-gray-200 border border-gray-600 rounded px-2.5 py-2 text-xs"
            >
              <option value={0.75}>🐢 0.75x</option>
              <option value={1}>⚡ 1.0x (Normal)</option>
              <option value={1.25}>🐇 1.25x</option>
              <option value={1.5}>🚀 1.5x</option>
              <option value={2}>⚡ 2.0x</option>
            </select>

            <button
              onClick={baixarAudioAtual}
              disabled={!voiceId || paragrafos.length === 0}
              className="px-3 py-2 border border-gray-600 rounded text-xs font-medium text-gray-200 hover:bg-gray-800 disabled:opacity-40 truncate"
            >
              💾 Baixar MP3
            </button>

            <button
              onClick={() => {
                pararLeitura();
                setIndiceAtual((prev) => Math.max(0, prev - 1));
              }}
              disabled={indiceAtual === 0}
              className="px-3 py-2 border border-gray-600 rounded text-xs font-medium text-gray-200 hover:bg-gray-800 disabled:opacity-40"
            >
              ⏮️ Anterior
            </button>

            <button
              onClick={() => {
                pararLeitura();
                setIndiceAtual((prev) => Math.min(paragrafos.length - 1, prev + 1));
              }}
              disabled={indiceAtual >= paragrafos.length - 1}
              className="px-3 py-2 border border-gray-600 rounded text-xs font-medium text-gray-200 hover:bg-gray-800 disabled:opacity-40"
            >
              ⏭️ Próximo
            </button>

            {!lendo ? (
              <button
                onClick={iniciarLeitura}
                className="col-span-2 sm:col-span-1 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold"
              >
                ▶️ Ler Livro
              </button>
            ) : (
              <button
                onClick={pararLeitura}
                className="col-span-2 sm:col-span-1 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs font-semibold"
              >
                ⏸️ Pausar
              </button>
            )}

            <button
              onClick={baixarLivroCompletoMP3}
              disabled={!voiceId || paragrafos.length === 0 || Boolean(exportandoCompleto)}
              className="col-span-2 sm:col-span-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-medium disabled:opacity-40 truncate"
            >
              {exportandoCompleto || '📚 Baixar Livro Completo (MP3)'}
            </button>
          </div>

          <div className="border-t border-gray-700 pt-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMostrarPainelElenco(!mostrarPainelElenco)}
                className="px-3 py-1.5 rounded-lg bg-purple-950/80 border border-purple-500/60 text-purple-200 text-xs font-medium hover:bg-purple-900/70"
              >
                🎭 Elenco de Vozes ({Object.keys(elencoVozes).length + 1}) {mostrarPainelElenco ? '▲' : '▼'}
              </button>

              {personagemFalando && lendo && (
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-950 border border-emerald-500 text-emerald-300 animate-pulse">
                  🗣️ Falando agora: <strong>{personagemFalando}</strong>
                </span>
              )}

              <button
                type="button"
                onClick={detectarPersonagensIA}
                disabled={detectandoPersonagens}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
              >
                {detectandoPersonagens ? '⏳ Analisando livro...' : '✨ Detectar Personagens com IA'}
              </button>
            </div>

            {mostrarPainelElenco && (
              <div className="p-3 rounded-lg bg-gray-900/90 border border-gray-700 space-y-3">
                <p className="text-xs text-gray-400">
                  Defina uma voz fixa para cada personagem. O <strong>Narrador</strong> usa a voz principal selecionada no Painel 1.
                </p>

                <div className="flex items-center justify-between gap-2 text-xs bg-gray-800/70 p-2 rounded">
                  <span className="font-semibold text-amber-300">📖 Narrador (Padrão)</span>
                  <span className="text-gray-400 truncate max-w-[180px]">
                    {VOZES_PRONTAS.find((v) => v.id === voiceId)?.nome || 'Voz Clonada Ativa'}
                  </span>
                </div>

                {Object.entries(elencoVozes).map(([nomePers, vozPersId]) => (
                  <div key={nomePers} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-gray-800 p-2 rounded">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-purple-200">🎭 {nomePers}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setElencoVozes((prev) => {
                            const copia = { ...prev };
                            delete copia[nomePers];
                            return copia;
                          });
                        }}
                        className="sm:hidden text-xs text-red-400 px-2"
                      >
                        Remover
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                      value={usarVozGratuita ? (vozesNativas.some((v) => v.name === vozPersId) ? vozPersId : (vozesNativas[0]?.name || '')) : vozPersId}
                      onChange={(e) =>
                        setElencoVozes((prev) => ({ ...prev, [nomePers]: e.target.value }))
                      }
                      className="w-full sm:w-56 bg-gray-900 text-white border border-gray-600 rounded px-2 py-1.5 text-xs"
                    >
                      {usarVozGratuita ? (
                        vozesNativas.map((voz, idx) => (
                          <option key={`${voz.name}-${idx}`} value={voz.name}>
                            {voz.name}
                          </option>
                        ))
                      ) : (
                        <>
                          {voiceId && !vozesDisponiveis.some((v) => v.id === voiceId) && (
                            <option value={voiceId}>Minha Voz Clonada</option>
                          )}
                          {vozesDisponiveis.map((v) => (
                            <option key={v.id} value={v.id}>
                              {(v as { name?: string; nome?: string }).name || (v as { name?: string; nome?: string }).nome || v.id}
                            </option>
                          ))}
                        </>
                      )}
                    </select>

                      <button
                        type="button"
                        onClick={() => {
                          setElencoVozes((prev) => {
                            const copia = { ...prev };
                            delete copia[nomePers];
                            return copia;
                          });
                        }}
                        className="hidden sm:inline text-xs text-red-400 hover:text-red-300 px-1.5"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={novoPersonagem}
                    onChange={(e) => setNovoPersonagem(e.target.value)}
                    placeholder="Nome do personagem (ex: Sterlina)..."
                    className="flex-1 bg-gray-950 text-white border border-gray-700 rounded px-2.5 py-1.5 text-xs focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={adicionarPersonagemManual}
                    className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white text-xs font-medium rounded shrink-0"
                  >
                    + Adicionar
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto space-y-3 pr-2 leading-relaxed">
          {paragrafos.map((paragrafo, idx) => (
            <p
              key={idx}
              id={`paragrafo-${idx}`}
              onClick={() => {
                pararLeitura();
                setIndiceAtual(idx);
              }}
              className={
                idx === indiceAtual
                  ? 'p-3 rounded-lg cursor-pointer bg-yellow-100 border-l-4 border-yellow-500 font-medium text-gray-900 whitespace-pre-line transition-colors'
                  : 'p-3 rounded-lg cursor-pointer text-gray-300 hover:bg-gray-800/60 whitespace-pre-line transition-colors'
              }
            >
              {limparVisualTexto(paragrafo)}
            </p>
          ))}
        </div>
        </section>
      )}
    </main>
  );
}