export default function PrivacidadePage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-12 text-zinc-200 space-y-6">
      <h1 className="text-3xl font-bold text-white">Política de Privacidade — Leitor com IA</h1>
      <p className="text-sm text-zinc-400">Última atualização: Dezembro de 2026</p>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-white">1. Dados Recolhidos</h2>
        <p>
          O aplicativo <strong>Leitor com IA</strong> recolhe apenas o endereço de e-mail necessário para autenticação da conta,
          gestão do saldo de créditos de narração e histórico de recargas realizadas pelo utilizador.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-white">2. Uso de Textos e Áudio</h2>
        <p>
          Os textos e documentos enviados pelo utilizador são processados exclusivamente para conversão em áudio (Text-to-Speech)
          e tradução solicitada, não sendo vendidos ou partilhados com terceiros para fins publicitários.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-white">3. Pagamentos</h2>
        <p>
          As transações de compra de pacotes de créditos são processadas de forma segura através do Mercado Pago.
          Não armazenamos dados bancários ou de cartão de crédito nos nossos servidores.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-white">4. Contacto</h2>
        <p>
          Para dúvidas, suporte ou solicitação de exclusão de conta e dados, entre em contacto pelo e-mail:
          <strong> ricardoupitsleal@gmail.com</strong>.
        </p>
      </section>
    </main>
  );
}