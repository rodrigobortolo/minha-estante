/* -----------------------------------------------------------------
   PARTE C — DESENHAR A TELA
------------------------------------------------------------------ */
function desenharContadores() {
  const total = itens.length;
  const botoes = [["", "Tudo", total]].concat(
    Object.entries(TIPOS).map(([chave, nome]) =>
      [chave, nome, itens.filter(i => i.tipo === chave).length])
  );
  $("contadores").innerHTML = botoes.map(([chave, nome, qtd]) => `
    <button class="contador ${filtroTipo === chave ? "ativo" : ""}" data-tipo="${chave}">
      <b>${qtd}</b><span>${nome}</span>
    </button>`).join("");
}

function itensVisiveis() {
  const palavras = textoBusca($("busca").value).split(" ").filter(Boolean);
  const status = $("filtroStatus").value;
  const tag = $("filtroTag").value;
  const genero = $("filtroGenero").value;
  const editora = $("filtroEditora").value;

  let lista = itens.filter(i =>
    (!filtroTipo || i.tipo === filtroTipo) &&
    (!filtroSerie || chaveSerie(i.serie) === filtroSerie) &&
    (!filtroExtra || casaFiltroExtra(i)) &&
    (!status || (status === "favoritos" ? i.favorito
               : status === "lidosemdata" ? i.status === "lido" && !i.dataLeitura && !i.dataDesconhecida
               : status === "possuo" ? ["tenho", "lendo", "lido"].includes(i.status)
               : i.status === status)) &&
    (!tag || (i.tags || []).includes(tag)) &&
    (!genero || (i.generos || []).some(g => g.toLowerCase() === genero.toLowerCase())) &&
    (!editora || normalizar(i.editora) === normalizar(editora)) &&
    (!palavras.length || casaBusca(i, palavras))
  );

  const ordem = $("ordem").value;
  const comparar = {
    recentes: (a, b) => b.criadoEm - a.criadoEm,
    titulo:   (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
    serie:    (a, b) => (a.serie || a.titulo).localeCompare(b.serie || b.titulo, "pt-BR")
                        || (a.volume || 0) - (b.volume || 0),
    ano:      (a, b) => (b.ano || 0) - (a.ano || 0),
    nota:     (a, b) => (b.nota || 0) - (a.nota || 0),
    preco:    (a, b) => (b.preco || 0) - (a.preco || 0),
    leitura:  (a, b) => (b.dataLeitura || "").localeCompare(a.dataLeitura || ""),
    compra:   (a, b) => (b.dataCompra || "").localeCompare(a.dataCompra || "") || b.criadoEm - a.criadoEm,
  };
  lista.sort(comparar[ordem]);
  // na busca, quem bate no título, série ou autor vem antes de quem bate só na sinopse
  if (palavras.length) {
    const principais = lista.filter(i => casaBusca(i, palavras, false));
    return [...principais, ...lista.filter(i => !principais.includes(i))];
  }
  return lista;
}

// Busca: ignora acentos, maiúsculas e a ordem das palavras ("historia universo" acha "A História do Universo")
function textoBusca(t) {
  return String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}
function casaBusca(i, palavras, comSinopse = true) {
  const campos = [i.titulo, i.serie, i.autor, i.editora, i.isbn, i.lojaCompra, i.anotacao,
                  ...(i.tags || []), ...(i.generos || []), comSinopse ? i.obs : ""];
  const texto = " " + textoBusca(campos.join(" ")) + " ";
  return palavras.every(p => texto.includes(p));
}

function desenharGrade() {
  const lista = itensVisiveis();

  if (itens.length === 0) {
    $("grade").innerHTML = `<div class="vazio" style="grid-column:1/-1">
      <strong>Estante vazia!</strong>
      Clique em <b>+ Adicionar</b> para cadastrar seu primeiro item.</div>`;
    return;
  }
  if (lista.length === 0) {
    $("grade").innerHTML = `<div class="vazio" style="grid-column:1/-1">
      <strong>Nada encontrado</strong>Tente outra busca ou limpe os filtros.</div>`;
    return;
  }

  // AGRUPAR COLEÇÕES: os volumes de uma série viram um card só.
  // Percorremos a lista já filtrada e ordenada; a coleção aparece na posição
  // do primeiro volume dela que estiver na lista.
  const series = new Map(calcularSeries().map(s => [s.chave, s]));
  const podeAgrupar = agrupar && !selecionando && !filtroSerie;
  const blocos = [];
  const jaMostradas = new Set();
  for (const i of lista) {
    const chave = chaveSerie(i.serie);
    const s = chave && series.get(chave);
    if (!podeAgrupar || !s || (s.itens.length < 2 && s.total < 2)) { blocos.push(cardItem(i)); continue; }
    if (jaMostradas.has(chave)) continue;
    jaMostradas.add(chave);
    blocos.push(cardColecao(s));
  }
  $("grade").innerHTML = blocos.join("");
}

// Card de uma coleção: capa do volume 1, pilha de volumes e barra de progresso
function cardColecao(s) {
  const pct = s.total ? Math.round(s.tenho.length / s.total * 100) : 100;
  const capa = `<span class="texto-capa">${escapar(s.nome)}</span>` +
    (s.capa ? `<img src="${escapar(s.capa)}" alt="Capa de ${escapar(s.nome)}" loading="lazy" onerror="this.remove()">` : "");
  return `
    <article class="card colecao-card" data-colecao="${escapar(s.chave)}" tabindex="0"
      aria-label="Coleção ${escapar(s.nome)}: ${s.tenho.length} de ${s.total || "?"} volumes">
      <div class="capa t-${s.tipo} ${s.capaSemTer ? "sem-ter" : ""}">${capa}
        <span class="pilha" title="${s.tenho.length} de ${s.total || "?"} volumes">${s.tenho.length}/${s.total || "?"}</span>
      </div>
      <div class="info">
        <h3>${escapar(s.nome)}</h3>
        <div class="meta">${comIcone(iconeColecao(s), escapar(primeiroAutor((s.itens.find(i => i.autor) || {}).autor) || (s.itens.find(i => i.editora) || {}).editora || ""))}</div>
      </div>
    </article>`;
}

// Faixa colorida embaixo da capa: cinza = tenho, azul = lendo (com progresso),
// verde = lido, amarelo = lista de desejos
function faixaStatus(i) {
  let estilo = "";
  if (i.status === "lendo" && i.paginas) {
    const pct = Math.min(100, Math.round((i.paginaAtual || 0) / i.paginas * 100));
    estilo = `style="background:linear-gradient(to right, var(--lendo) ${pct}%, var(--borda) ${pct}%)"`;
  }
  return `<div class="faixa-status s-${i.status}" ${estilo} title="${STATUS[i.status] || ""}"></div>`;
}

/* ---- Ícone de status embaixo da capa (ao lado do autor / do "Vol. N") ----
   Lido ✓ · Lendo (livro + %) · Lista de desejos (marcador) · Não tenho (proibido).
   "Tenho" é o normal da estante: sem ícone. Coleções: troféu (completa),
   calendário (em dia) ou quebra-cabeça + "−N" (faltam N volumes). */
const ICONES_STATUS = {
  lido: '<path d="M5 12l5 5L20 7"/>',
  lendo: '<path d="M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6v13M12 6v13M21 6v13"/>',
  desejo: '<path d="M18 7v14l-6-4-6 4V7a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4z"/>',
  naotenho: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>',
  completa: '<path d="M8 21h8M12 17v4M7 4h10v7a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  emdia: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16M9 16l2 2 4-4"/>',
  faltam: '<path d="M4 7h3a1 1 0 0 0 1-1v-1a2 2 0 0 1 4 0v1a1 1 0 0 0 1 1h3a1 1 0 0 1 1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 1 0 4h-1a1 1 0 0 0-1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-1a2 2 0 0 0-4 0v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a2 2 0 0 0 0-4h-1a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1"/>',
};
const NOMES_ICONE = { lido: "Lido", lendo: "Lendo", desejo: "Lista de desejos", naotenho: "Não tenho",
  completa: "Coleção completa", emdia: "Em dia (ainda saem volumes)", faltam: "Faltam volumes" };
function icone(tipo, nome = NOMES_ICONE[tipo]) {
  return `<span class="ic s-${tipo}" title="${nome}" role="img" aria-label="${nome}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES_STATUS[tipo]}</svg></span>`;
}
// ícone (e % de leitura) de um item; vazio para "tenho"
function iconeStatus(i) {
  if (!ICONES_STATUS[i.status]) return "";
  if (i.status === "lendo") {
    if (!i.paginas) return icone("lendo");
    const p = Math.min(100, Math.round((i.paginaAtual || 0) / i.paginas * 100));
    return icone("lendo", `Lendo: página ${i.paginaAtual || 0} de ${i.paginas}`) + `<span class="ic-txt s-lendo">${p}%</span>`;
  }
  if (i.status === "lido" && i.nota) return icone("lido", "Lido · " + "★".repeat(i.nota));
  return icone(i.status);
}
function iconeColecao(s) {
  if (!s.total) return "";
  if (s.faltam.length) {
    const nome = s.faltam.length === 1 ? "Falta 1 volume" : `Faltam ${s.faltam.length} volumes`;
    return icone("faltam", nome) + `<span class="ic-txt s-faltam">−${s.faltam.length}</span>`;
  }
  return icone(s.emDia ? "emdia" : "completa");
}
// "✓ Autor" ou "40% · Autor" (o ponto só aparece depois de um número)
function comIcone(ic, texto) {
  if (!ic) return texto;
  if (!texto) return ic;
  return ic.includes("ic-txt") ? `${ic}<span class="ic-sep">·</span>${texto}` : `${ic}${texto}`;
}

// "Eiichiro Oda, Luiza Marcondes, Beatriz Poszar" → "Eiichiro Oda"
// (as bases brasileiras costumam listar tradutores junto com o autor)
function primeiroAutor(texto) {
  return (texto || "").split(",")[0].trim();
}

// Uma linha curta de status embaixo do título
function textoStatusCard(i) {
  if ($("ordem").value === "compra" && i.dataCompra)
    return `<div class="status tenho">🛒 ${dataBR(i.dataCompra)}${i.lojaCompra ? " · " + escapar(i.lojaCompra) : ""}</div>`;
  if (i.status === "lendo") {
    const pct = i.paginas ? ` ${Math.min(100, Math.round((i.paginaAtual || 0) / i.paginas * 100))}%` : "";
    return `<div class="status lendo">Lendo${pct}</div>`;
  }
  if (i.status === "lido") return `<div class="status lido">Lido${i.nota ? " · " + "★".repeat(i.nota) : ""}</div>`;
  if (i.status === "desejo") return `<div class="status desejo">Lista de desejos</div>`;
  if (i.status === "naotenho") return `<div class="status naotenho">Não tenho</div>`;
  if (i.status === "tenho") return `<div class="status tenho">Tenho</div>`;
  return "";
}

// Card de um item comum
function cardItem(i) {
    // "Maus: a história de um sobrevivente" → principal "Maus", subtítulo "a história…"
    const [principal, ...resto] = i.titulo.split(": ");
    const subtitulo = resto.join(": ");
    // O texto fica sempre por baixo; se a imagem falhar (onerror), ela some e o texto aparece
    const capa = `<span class="texto-capa">${escapar(principal)}</span>` + (i.capa
      ? `<img src="${escapar(i.capa)}" alt="Capa de ${escapar(i.titulo)}" loading="lazy" onerror="this.remove()">`
      : "");
    return `
      <article class="card ${selecionados.has(i.id) ? "selecionado" : ""}" data-abrir="${i.id}" tabindex="0"
        ${selecionando ? `aria-pressed="${selecionados.has(i.id)}"` : ""}>
        <div class="capa t-${i.tipo} ${naoTem(i) ? "sem-ter" : ""}">
          ${i.volume ? `<span class="selo-vol">#${escapar(i.volume)}</span>` : ""}${capa}
          ${selecionando ? `<span class="marca-sel" aria-hidden="true">✓</span>` : ""}
          <button class="fav ${i.favorito ? "on" : ""}" data-fav="${i.id}"
            aria-label="${i.favorito ? "Tirar dos favoritos" : "Marcar como favorito"}" aria-pressed="${!!i.favorito}">♥</button>
          <div class="acoes-card">
            <button data-editar="${i.id}" title="Editar" aria-label="Editar">✏️</button>
            <button data-apagar="${i.id}" title="Excluir" aria-label="Excluir">🗑</button>
          </div>
        </div>
        <div class="info">
          <h3 title="${escapar(i.titulo)}">${escapar(principal)}${i.volume && !/\d\s*$/.test(principal) ? " " + i.volume : ""}</h3>
          <div class="meta">${comIcone(iconeStatus(i), escapar(primeiroAutor(i.autor) || i.editora || ""))}</div>
          ${$("ordem").value === "compra" && i.dataCompra ? textoStatusCard(i) : ""}
        </div>
      </article>`;
}

function desenhar() {
  desenharContadores();
  // abas e chip de série
  // "chips" dos filtros especiais dos filtros especiais (série, autor, editora, mês)
  const serie = filtroSerie && calcularSeries().find(s => s.chave === filtroSerie);
  const chips = [];
  if (serie) chips.push(`<span class="chip">Série: ${escapar(serie.nome)} · ${serie.tenho.length} vol.
         <button type="button" id="fecharSerie" aria-label="Tirar filtro de série">✕</button></span>`);
  if (filtroExtra) chips.push(`<span class="chip">${escapar(rotuloFiltroExtra())} · ${itensVisiveis().length === 1 ? "1 item" : itensVisiveis().length + " itens"}
         <button type="button" id="fecharExtra" aria-label="Tirar filtro">✕</button></span>`);
  $("chipSerie").hidden = chips.length === 0;
  $("chipSerie").innerHTML = chips.join(" ");
  // atualiza as opções dos filtros com o que existe na estante, mantendo a escolha
  preencherSelect("filtroTag", "Tags", todasAsTags());
  preencherSelect("filtroGenero", "Gêneros", valoresUnicos(itens.flatMap(i => i.generos || [])));
  preencherSelect("filtroEditora", "Editoras", valoresUnicos(itens.map(i => i.editora)));

  desenharAlertas();

  // modo seleção: só faz sentido na grade e na tabela
  if (selecionando && !["itens", "tabela"].includes(visao)) visao = "itens";
  document.body.classList.toggle("selecionando", selecionando);
  $("barraLote").hidden = !selecionando;
  $("btnSelecionar").setAttribute("aria-pressed", selecionando);
  $("btnSelecionarBarra").setAttribute("aria-pressed", selecionando);
  $("btnSelecionarBarra").classList.toggle("ativo", selecionando);
  $("contaSel").textContent = selecionados.size === 1 ? "1 selecionado" : `${selecionados.size} selecionados`;
  // aba ativa ("Estante" vale para a grade e para a tabela)
  const abaDaVisao = visao === "tabela" ? "itens" : visao;
  document.querySelectorAll(".aba").forEach(a => a.classList.toggle("ativa", a.dataset.visao === abaDaVisao));
  document.querySelectorAll(".troca-visao button").forEach(b => b.classList.toggle("ativo", b.dataset.visao === visao));
  // a barra de tipos e filtros só aparece na Estante
  document.querySelector(".barra-ferramentas").hidden = !["itens", "tabela"].includes(visao);
  atualizarBotaoFiltros();

  // Um objeto que liga cada visão à função que a desenha
  const desenhos = { inicio: desenharInicio, arrumar: desenharArrumar, itens: desenharGrade, tabela: desenharTabela, series: desenharSeries, stats: desenharStats, faltantes: desenharFaltantes };
  $("grade").className = visao === "itens" || visao === "series" ? "grade" : "";
  desenhos[visao]();
}

// "2026-04-07" → "07/04/2026"
function dataBR(iso) { return iso ? iso.split("-").reverse().join("/") : ""; }
