/* -----------------------------------------------------------------
   PARTE W — SITUAÇÃO DA COLEÇÃO
   No painel da coleção: ⋯ → "📌 Situação da coleção".
   • Situação: quantidade fixa, em publicação, terminada, em hiato, cancelada
   • Periodicidade: mensal, bimestral, … (para calcular o próximo lançamento)
   Fica em todos os volumes da coleção, nos campos "situacaoSerie" e
   "periodicidade" (os mesmos códigos que o AniList usa para a situação).
------------------------------------------------------------------ */
const SITUACOES_SERIE = {
  FIXED: "🔒 Quantidade fixa", RELEASING: "📖 Em publicação", FINISHED: "🏁 Terminada",
  HIATUS: "⏸️ Em hiato", CANCELLED: "✖️ Cancelada",
};
const PERIODOS = { mensal: 1, bimestral: 2, trimestral: 3, quadrimestral: 4, semestral: 6, anual: 12, irregular: 0 };
const NOMES_PERIODO = { mensal: "Mensal", bimestral: "Bimestral", trimestral: "Trimestral", quadrimestral: "Quadrimestral",
  semestral: "Semestral", anual: "Anual", irregular: "Irregular" };

// Soma meses a uma data "AAAA-MM-DD" (31/01 + 1 mês = 28 ou 29/02)
function somarMeses(iso, meses) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1 + meses, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ultimoDia));
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`;
}

function blocoSituacao(s) {
  const opcoes = (mapa, atual) => `<option value="">—</option>` +
    Object.entries(mapa).map(([v, t]) => `<option value="${v}" ${v === atual ? "selected" : ""}>${t}</option>`).join("");
  return `
    <div class="col-edicao sit">
      <label>Situação <select id="sitSituacao">${opcoes(SITUACOES_SERIE, s.situacao)}</select></label>
      <label>Periodicidade <select id="sitPeriodo">${opcoes(NOMES_PERIODO, s.periodicidade)}</select></label>
      <label><span id="sitRotuloTotal">Total de volumes</span> <input id="sitTotal" type="number" min="1" value="${s.total || ""}"></label>
      <label>Último volume saiu em <input id="sitUltimo" type="date"></label>
      <p class="dica" id="sitDica"></p>
      <div class="linha-botoes">
        <button type="button" class="btn principal" data-col-acao="salvarSituacao">Salvar</button>
        <button type="button" class="btn" data-col-acao="cancelarEdicao">Cancelar</button>
      </div>
    </div>`;
}

// Explica cada escolha (e troca o nome do campo do total)
function atualizarDicaSituacao() {
  const sit = $("sitSituacao")?.value, per = $("sitPeriodo")?.value;
  if (!sit && sit !== "") return;
  const andamento = sit === "RELEASING" || sit === "HIATUS";
  $("sitRotuloTotal").textContent = andamento ? "Publicados até agora" : "Total de volumes";
  const dicas = {
    FIXED: "Coleção fechada, com número certo de volumes (ex.: Salvat). Completa = acabou.",
    RELEASING: "Ainda sai volume novo. Se você tiver todos os publicados, aparece \"em dia\" em vez de \"completa\".",
    FINISHED: "A série já terminou de ser publicada.",
    HIATUS: "A publicação está parada por enquanto.",
    CANCELLED: "A editora parou de publicar.",
  };
  let texto = dicas[sit] || "";
  if (andamento && PERIODOS[per]) texto += " Com a data do último volume, o app calcula o próximo lançamento e avisa no dia.";
  $("sitDica").textContent = texto;
}
$("colecao").addEventListener("change", (e) => {
  if (e.target.id === "sitSituacao" || e.target.id === "sitPeriodo") atualizarDicaSituacao();
});

async function salvarSituacao(s) {
  const situacao = $("sitSituacao").value, periodicidade = $("sitPeriodo").value;
  const total = Number($("sitTotal").value) || null, ultimo = $("sitUltimo").value;
  const andamento = situacao === "RELEASING" || situacao === "HIATUS";
  let lancamento;                          // undefined = não mexe
  if (ultimo && situacao === "RELEASING" && PERIODOS[periodicidade]) {
    const maior = Math.max(total || 0, s.total || 0, ...s.itens.map(i => Number(i.volume) || 0));
    lancamento = { data: somarMeses(ultimo, PERIODOS[periodicidade]), volume: maior + 1 };
  }
  if (!andamento && s.lancamento && (situacao === "FINISHED" || situacao === "CANCELLED")) lancamento = null;
  const antigos = s.itens.map(i => ({ ...i }));
  const novos = s.itens.map(i => {
    const x = { ...i, situacaoSerie: situacao, periodicidade };
    if (situacao) x.serieFinalizada = situacao === "FINISHED" || situacao === "FIXED";
    else delete x.serieFinalizada;
    if (total) x.totalSerie = total;
    if (lancamento !== undefined) x.proximoLancamento = lancamento;
    return x;
  });
  modoColecao = "";
  await salvarLote(novos, antigos, `📌 ${s.nome}: ${SITUACOES_SERIE[situacao] || "situação removida"}` +
    (lancamento ? ` · próximo (vol. ${lancamento.volume}) em ${dataCurta(lancamento.data)}` : ""));
}

$("colecao").addEventListener("click", async (e) => {
  const acao = e.target.closest("[data-col-acao]")?.dataset.colAcao;
  if (acao !== "situacao" && acao !== "salvarSituacao") return;
  const s = calcularSeries().find(x => x.chave === colecaoAtual);
  if (!s) return;
  if (acao === "situacao") {
    modoColecao = modoColecao === "situacao" ? "" : "situacao";
    abrirColecao(s.chave, true);
    return atualizarDicaSituacao();
  }
  await salvarSituacao(s);
});

// Coleção periódica: quando um lançamento chega, já agenda o próximo
// (chamado pelo lembrete de lançamento em 18-colecoes-extra.js)
function proximoPeriodico(s) {
  const meses = PERIODOS[s.periodicidade];
  if (!s.lancamento || !meses || s.situacao !== "RELEASING") return null;
  return { data: somarMeses(s.lancamento.data, meses), volume: (s.lancamento.volume || s.total) + 1 };
}
