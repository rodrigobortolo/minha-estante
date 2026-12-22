/* -----------------------------------------------------------------
   PARTE S — PÁGINA INICIAL
   Um resumo da estante: atalhos, números, o que você está lendo,
   coleções quase completas, lançamentos e o que entrou por último.
   É a primeira tela ao abrir o site (aba "Início" ou clicando no nome).
------------------------------------------------------------------ */
const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function saudacao() {
  const h = new Date().getHours();
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function capinha(i, extra = "") {
  return `<div class="in-capa t-${i.tipo} ${naoTem(i) ? "sem-ter" : ""}">
      ${escapar((i.titulo || "?").slice(0, 2))}
      ${i.capa ? `<img src="${escapar(i.capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${extra}
    </div>`;
}

function desenharInicio() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const series = calcularSeries();
  const completas = series.filter(s => s.completa).length;
  const lidosAno = itens.filter(i => i.status === "lido" && (i.dataLeitura || "").startsWith(String(ano))).length;
  const meta = lerMeta(ano);
  const desejos = itens.filter(i => i.status === "desejo").length;
  const lendo = itens.filter(i => i.status === "lendo")
    .sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0)).slice(0, 6);
  const quase = series.filter(s => s.total && s.faltam.length && s.faltam.length <= 3)
    .sort((a, b) => a.faltam.length - b.faltam.length || b.total - a.total).slice(0, 6);
  const lancamentos = series.filter(s => s.lancamento && s.lancamento.data)
    .sort((a, b) => a.lancamento.data.localeCompare(b.lancamento.data)).slice(0, 5);
  const recentes = [...itens].sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)).slice(0, 12);
  const problemas = itens.length ? analisarEstante().total : 0;
  const ondeSalva = bd.nome === "nuvem" ? "☁️ salvo na nuvem" : "💾 salvo neste aparelho";

  const numero = (valor, rotulo, acao, detalhe = "") => `
    <button type="button" class="in-numero" data-inicio="${acao}">
      <b>${valor}</b><span>${rotulo}</span>${detalhe ? `<small>${detalhe}</small>` : ""}
    </button>`;

  const secao = (titulo, conteudo, acao = "", textoAcao = "") => conteudo ? `
    <section class="in-secao">
      <div class="in-secao-topo"><h3>${titulo}</h3>
        ${acao ? `<button type="button" class="link" data-inicio="${acao}">${textoAcao}</button>` : ""}</div>
      ${conteudo}
    </section>` : "";

  const blocoLendo = lendo.map(i => {
    const pct = i.paginas && i.paginaAtual ? Math.min(100, Math.round(i.paginaAtual / i.paginas * 100)) : 0;
    return `<button type="button" class="in-lendo" data-abrir="${i.id}">
        ${capinha(i)}
        <span class="in-lendo-txt"><b>${escapar(i.titulo)}</b>
          <small>${pct ? `${i.paginaAtual} de ${i.paginas} páginas` : escapar(primeiroAutor(i.autor) || "")}</small>
          <span class="in-barra"><span style="width:${pct}%"></span></span></span>
      </button>`;
  }).join("");

  const blocoQuase = quase.map(s => `
    <button type="button" class="in-linha" data-colecao="${escapar(s.chave)}">
      <span><b>${escapar(s.nome)}</b><small>${s.tenho.length} de ${s.total}</small></span>
      <span class="in-falta">${s.faltam.length === 1 ? "falta o " : "faltam "}${s.faltam.slice(0, 3).join(", ")}</span>
    </button>`).join("");

  const blocoLanc = lancamentos.map(s => `
    <button type="button" class="in-linha" data-colecao="${escapar(s.chave)}">
      <span><b>${escapar(s.nome)}</b><small>vol. ${s.lancamento.volume || "?"}</small></span>
      <span class="in-data ${s.lancamento.data <= hojeISO() ? "saiu" : ""}">${dataCurta(s.lancamento.data)}</span>
    </button>`).join("");

  const blocoRecentes = recentes.length ? `<div class="in-recentes">${recentes.map(i => `
    <button type="button" class="in-recente" data-abrir="${i.id}" title="${escapar(i.titulo)}">
      ${capinha(i)}<span>${escapar(i.titulo)}</span>
    </button>`).join("")}</div>` : "";

  $("grade").innerHTML = `
    <div class="inicio">
      <section class="in-ola">
        <h2>${saudacao()}!</h2>
        <p>${DIAS_SEMANA[agora.getDay()]}, ${agora.getDate()} de ${NOMES_MES[agora.getMonth()]}</p>
      </section>

      <div class="in-acoes">
        <button type="button" class="btn principal" data-inicio="escanear">📷 Escanear</button>
        <button type="button" class="btn" data-inicio="novo">+ Adicionar</button>
        <button type="button" class="btn" data-inicio="colecao">🗂️ Nova coleção</button>
        <button type="button" class="btn" data-retro="abrir">✨ Retrospectiva ${agora.getFullYear()}</button>
        <button type="button" class="btn" data-inicio="mapa">🔢 Mapa</button>
        <button type="button" class="btn" data-inicio="faltantes">✅ Faltantes</button>
        <button type="button" class="btn ${problemas ? "com-aviso" : ""}" data-inicio="arrumar">🧹 Arrumar${problemas ? ` <span class="bolinha">${problemas}</span>` : ""}</button>
      </div>

      ${itens.length ? `
      <div class="in-numeros">
        ${numero(itens.length, itens.length === 1 ? "item" : "itens", "estante")}
        ${numero(series.length, series.length === 1 ? "coleção" : "coleções", "series", `${completas} ${completas === 1 ? "completa" : "completas"}`)}
        ${numero(meta ? `${lidosAno}/${meta}` : lidosAno, `lidos em ${ano}`, "stats", meta ? `${Math.min(100, Math.round(lidosAno / meta * 100))}% da meta` : "defina uma meta")}
        ${numero(desejos, "na lista de desejos", "desejos")}
      </div>` : `
      <div class="vazio"><strong>Sua estante está vazia</strong>
        Comece escaneando o código de barras de um livro, ou crie uma coleção e marque os volumes que você tem.</div>`}

      ${secao("📖 Lendo agora", blocoLendo && `<div class="in-lendo-lista">${blocoLendo}</div>`)}
      ${secao("📅 Próximos lançamentos", blocoLanc && `<div class="in-lista">${blocoLanc}</div>`)}
      ${secao("🧩 Quase completas", blocoQuase && `<div class="in-lista">${blocoQuase}</div>`, "faltantes", "ver faltantes")}
      ${secao("🆕 Adicionados por último", blocoRecentes, "estante", "ver estante")}

      <footer class="in-rodape">Minha Estante · versão ${VERSAO_APP} (${DATA_VERSAO}) · ${ondeSalva}</footer>
    </div>`;
}

$("grade").addEventListener("click", (e) => {
  if (visao !== "inicio") return;
  const acao = e.target.closest("[data-inicio]")?.dataset.inicio;
  if (!acao) return;
  if (acao === "escanear") return abrirScanner();
  if (acao === "novo") return abrirFormulario(null);
  if (acao === "colecao") return abrirNovaColecao();
  if (acao === "desejos") return filtrarPor("status", "desejo");
  if (acao === "mapa") { modoColecoes = "mapa"; gravarPref("modo-colecoes", "mapa"); return mudarVisao("series"); }
  if (acao === "estante") return mudarVisao("itens");
  mudarVisao(acao);    // series, faltantes, stats
  window.scrollTo(0, 0);
});

// clicar no nome "Minha estante" volta para o início
$("logoInicio").addEventListener("click", () => { mudarVisao("inicio"); window.scrollTo(0, 0); });

// versão no menu ⋯
$("versaoTopo").textContent = "v" + VERSAO_APP;
$("versaoApp").textContent = `${VERSAO_APP} (${DATA_VERSAO})`;
