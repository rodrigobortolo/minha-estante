/* -----------------------------------------------------------------
   PARTE H — SÉRIES (agrupar volumes e mostrar o que falta)
   Usamos um Map (dicionário): chave = nome da série em minúsculas,
   valor = dados da série. Assim "One Piece" e "one piece " viram a mesma.
------------------------------------------------------------------ */
function chaveSerie(nome) {
  return (nome || "").trim().toLowerCase();
}

// [3,5,7,8,9,10] → "3, 5, 7–10"
function faixas(numeros) {
  const partes = [];
  for (let n = 0; n < numeros.length; n++) {
    let fim = n;
    while (numeros[fim + 1] === numeros[fim] + 1) fim++;
    partes.push(fim > n ? `${numeros[n]}–${numeros[fim]}` : `${numeros[n]}`);
    n = fim;
  }
  return partes.join(", ");
}

function calcularSeries() {
  const mapa = new Map();
  for (const i of itens) {
    const chave = chaveSerie(i.serie);
    if (!chave) continue;                       // item sem série: fica de fora
    if (!mapa.has(chave)) mapa.set(chave, { chave, nome: i.serie.trim(), itens: [] });
    mapa.get(chave).itens.push(i);
  }

  return [...mapa.values()].map(s => {
    s.itens.sort((a, b) => (a.volume || 0) - (b.volume || 0));
    const numeros = (lista) => [...new Set(lista.map(i => i.volume).filter(v => v > 0))].sort((a, b) => a - b);
    s.tenho  = numeros(s.itens.filter(i => !naoTem(i)));   // lista de desejos e "não tenho" não contam
    s.desejo = numeros(s.itens.filter(i => i.status === "desejo")).filter(v => !s.tenho.includes(v));
    // total = o maior entre "Total de volumes" informado e o maior volume cadastrado
    s.total = Math.max(0, ...s.itens.map(i => i.totalSerie || 0), ...s.itens.map(i => i.volume || 0));
    s.faltam = [];
    for (let v = 1; v <= s.total; v++) if (!s.tenho.includes(v)) s.faltam.push(v);
    s.tipo = s.itens[0].tipo;
    // capa da coleção: a do 1º volume que você TEM; se nenhum seu tiver imagem,
    // usa a de um que você não tem, mas em preto e branco
    const comCapa = s.itens.filter(i => i.capa).sort((a, b) => (a.volume ?? 9999) - (b.volume ?? 9999));
    const doDono = comCapa.find(i => !naoTem(i));
    s.capa = (doDono || comCapa[0] || {}).capa || "";
    s.capaSemTer = !doDono && !!s.capa;
    // capas guardadas dos volumes que você ainda não tem (veja 18-colecoes-extra.js)
    s.capasVolumes = Object.assign({}, ...s.itens.map(i => i.capasVolumes || {}));
    s.lancamento = (s.itens.find(i => i.proximoLancamento) || {}).proximoLancamento || null;
    // marcado pelo AniList (ou por você): a série já terminou de ser publicada?
    const fin = s.itens.find(i => typeof i.serieFinalizada === "boolean");
    s.finalizada = fin ? fin.serieFinalizada : undefined;
    s.situacao = (s.itens.find(i => i.situacaoSerie) || {}).situacaoSerie || "";
    s.periodicidade = (s.itens.find(i => i.periodicidade) || {}).periodicidade || "";
    // em publicação: ter todos os publicados é estar "em dia", não "completa"
    s.emAndamento = s.situacao === "RELEASING" || s.situacao === "HIATUS";
    s.completa = s.total > 0 && !s.faltam.length && !s.emAndamento;
    s.emDia = s.total > 0 && !s.faltam.length && s.emAndamento;
    return s;
  }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function desenharSeries() {
  const series = seriesDoMapa();      // filtros da barra (18-colecoes-extra.js)
  const barra = barraColecoes(series.length);

  if (series.length === 0) {
    $("grade").innerHTML = barra + `<div class="vazio" style="grid-column:1/-1">
      <strong>Nenhuma coleção aqui</strong>Use <b>+ Nova coleção</b> para criar uma e marcar
      os volumes que você tem, ou preencha <b>Série</b> e <b>Volume</b> nos itens.</div>`;
    return;
  }
  if (modoColecoes === "mapa") {
    $("grade").innerHTML = barra + desenharMapa(series);
    return;
  }

  $("grade").innerHTML = barra + series.map(s => {
    const pct = s.total ? Math.round(s.tenho.length / s.total * 100) : 100;
    const capa = `<span class="texto-capa">${escapar(s.nome)}</span>` +
      (s.capa ? `<img src="${escapar(s.capa)}" alt="" loading="lazy" onerror="this.remove()">` : "");
    const situacao = s.faltam.length
      ? `<span class="faltam">Faltam: ${faixas(s.faltam)}</span>`
      : s.emDia ? `<span class="completa">✔ Em dia (sai volume novo)</span>`
      : `<span class="completa">✔ Coleção completa${s.total ? "" : "?"}</span>`;
    return `
      <article class="card serie-card" data-serie="${escapar(s.chave)}" tabindex="0">
        <div class="capa t-${s.tipo} ${s.capaSemTer ? "sem-ter" : ""}">
          <span class="etiqueta">${TIPOS[s.tipo]}</span>${capa}
          <span class="pilha">${s.itens.length} ${s.itens.length === 1 ? "item" : "itens"}</span>
        </div>
        <div class="info">
          <b>${escapar(s.nome)}</b>
          <div class="meta">${s.tenho.length} de ${s.total || "?"} volumes</div>
          <div class="barra" aria-hidden="true"><i style="width:${pct}%"></i></div>
          ${situacao}
          ${s.desejo.length ? `<span class="meta">⭐ Desejo: ${faixas(s.desejo)}</span>` : ""}
        </div>
      </article>`;
  }).join("");
}

function abrirSerie(chave) {
  filtroSerie = chave;
  visao = "itens";
  $("ordem").value = "serie";     // mostra os volumes em ordem
  desenhar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* -----------------------------------------------------------------
   PARTE I — FICHA DO ITEM (janela de detalhes)
------------------------------------------------------------------ */
let fichaId = null;

function abrirFicha(id, manterRolagem = false) {
  const i = itens.find(x => x.id === id);
  if (!i) return;
  fichaId = id;
  const fmtData = (iso) => new Date(iso + "T12:00").toLocaleDateString("pt-BR");
  const [principal, ...resto] = i.titulo.split(": ");
  const subtitulo = resto.join(": ");

  // linhas da tabela de dados (só as preenchidas)
  // [rótulo, valor, campo] — o campo serve para saber a origem (🌐 online / ✍️ manual)
  const campos = [
    ["Série", i.serie ? `${i.serie}${i.volume ? " · vol. " + i.volume : ""}` : "", "serie"],
    ["Autor(es)", i.autor, "autor"], ["Editora", i.editora, "editora"], ["Ano", i.ano, "ano"],
    ["Páginas", i.paginas, "paginas"], ["ISBN", i.isbn, "isbn"],
    i.ganhei ? ["Presente", `🎁 Ganhei${i.preco ? " · vale " + reais.format(i.preco) : ""}`, "ganhei"]
             : ["Preço pago", i.preco ? reais.format(i.preco) : "", "preco"],
    ["Comprado", [i.dataCompra && new Date(i.dataCompra + "T12:00").toLocaleDateString("pt-BR"), i.lojaCompra].filter(Boolean).join(" · "), "dataCompra"],
    ["Valor estimado", i.valorEstimado ? reais.format(i.valorEstimado) : "", "valorEstimado"],
    ["Estado", NOMES_ESTADO[i.estado] || "", "estado"],
    ["Edição especial", [...(i.especial || []).map(e => NOMES_ESPECIAL[e] || e), i.numeracao && "nº " + i.numeracao].filter(Boolean).join(" · "), "especial"],
    ["Leituras", i.vezesLido > 1 ? `${i.vezesLido} vezes` : "", "vezesLido"],
    ["Cópias", i.copias > 1 ? `${i.copias} exemplares` : "", "copias"],
    ["Minhas notas", i.anotacao || "", "anotacao"],
        ["Adicionado em", i.criadoEm > 1e12 ? new Date(i.criadoEm).toLocaleDateString("pt-BR") : "", ""],
  ].filter(([, valor]) => valor);
  const origem = i.origem || {};
  // autor(es) e editora viram links que mostram os outros livros deles
  const link = (campo, v) => `<button type="button" class="link-filtro" data-filtrar-campo="${campo}"
      data-filtrar-valor="${escapar(v)}" title="Ver todos de ${escapar(v)}">${escapar(v)}</button>`;
  const valorFicha = (campo, valor) =>
    campo === "autor" ? listaAutores(String(valor).split(",").map(a => a.trim()).filter(Boolean), (a) => link("autor", a))
    : campo === "editora" ? link("editora", String(valor).trim())
    : escapar(valor);
  const fonteCampo = (campo) => (i.fontesCampo || {})[campo] || i.fonteDados || "";
  const marca = (campo) => origem[campo] === "online"
    ? ` <span class="origem" title="Veio da busca online${fonteCampo(campo) ? " (" + escapar(fonteCampo(campo)) + ")" : ""}">🌐 <small>${escapar(nomeCurto(fonteCampo(campo)))}</small></span>`
    : origem[campo] === "manual" ? ` <span class="origem" title="Digitado por você">✍️</span>` : "";

  // progresso da série, com um "quadradinho" para cada volume
  let blocoSerie = "";
  const serie = i.serie && calcularSeries().find(s => s.chave === chaveSerie(i.serie));
  if (serie && serie.total > 0) {
    const chips = [];
    for (let v = 1; v <= serie.total; v++) {
      const dono = serie.itens.find(x => x.volume === v);
      const classe = serie.tenho.includes(v) ? "tem" : serie.desejo.includes(v) ? "des" : "falta";
      chips.push(`<button type="button" class="vol ${classe} ${i.volume === v ? "atual" : ""}"
        ${dono ? `data-ir="${dono.id}"` : "disabled"} title="Volume ${v}">${v}</button>`);
    }
    blocoSerie = `
      <h3>Série: ${serie.tenho.length} de ${serie.total} volumes</h3>
      <div class="barra"><i style="width:${Math.round(serie.tenho.length / serie.total * 100)}%"></i></div>
      <div class="volumes">${chips.join("")}</div>
      <div class="legenda">Verde: tenho · Amarelo: lista de desejos · Tracejado: falta ou "não tenho". Clique num volume para abrir.</div>`;
  }

  const capa = `${escapar(principal)}` +
    (i.capa ? `<img src="${escapar(i.capa)}" alt="Capa de ${escapar(i.titulo)}" onerror="this.remove()">` : "");
  // botões de status: o atual fica "apertado" (aria-pressed)
  const botoesStatus = Object.entries(STATUS).map(([chave, nome]) =>
    `<button type="button" data-status="${chave}" aria-pressed="${i.status === chave}">${nome}</button>`).join("");

  // 5 estrelas clicáveis
  const botoesNota = [1, 2, 3, 4, 5].map(n =>
    `<button type="button" data-nota="${n}" class="${n <= (i.nota || 0) ? "on" : ""}" aria-label="Nota ${n}">★</button>`).join("");

  // bloco de leitura: muda conforme o status
  let blocoLeitura = "";
  if (i.status === "lendo") {
    const atual = i.paginaAtual || 0;
    const total = i.paginas || 0;
    const pct = total ? Math.min(100, Math.round(atual / total * 100)) : 0;
    blocoLeitura = `
      <section class="leitura">
        <h3>📖 Progresso de leitura</h3>
        <div class="leitura-linha">
          <label>Página <input id="pagAtual" type="number" min="0" ${total ? `max="${total}"` : ""} value="${atual}"></label>
          <span>de</span>
          <input id="pagTotal" type="number" min="1" value="${total || ""}" placeholder="total" aria-label="Total de páginas">
          ${total ? `<b class="pct">${pct}%</b>` : ""}
        </div>
        ${total ? `<input id="pagSlider" type="range" min="0" max="${total}" value="${atual}" aria-label="Página atual">` : `<p class="dica">Informe o total de páginas para ver a porcentagem.</p>`}
        <div class="leitura-botoes">
          <button type="button" class="btn" data-mais="1">+1</button>
          <button type="button" class="btn" data-mais="10">+10</button>
          <button type="button" class="btn" data-mais="50">+50</button>
          <button type="button" class="btn principal" data-status="lido" data-hoje>✅ Terminei hoje!</button>
        </div>
        <p class="dica">${i.dataInicio ? `Começou em ${fmtData(i.dataInicio)}` : ""}${total && atual < total ? ` · faltam ${total - atual} páginas` : ""}</p>
      </section>`;
  } else if (i.status === "lido") {
    // três situações: com data · "não lembro" · ainda sem resposta
    blocoLeitura = i.dataDesconhecida ? `
      <section class="leitura">
        <div class="leitura-linha">✅ Lido · <span class="dica" style="margin:0">data não lembrada (não entra nas estatísticas por mês)</span>
          <button type="button" class="btn" data-acao="informarData">Informar data</button></div>
      </section>` : `
      <section class="leitura">
        <div class="leitura-linha">✅ Lido em
          <input id="dataLido" type="date" value="${i.dataLeitura || ""}" aria-label="Data de leitura">
          <button type="button" class="btn" data-acao="lidoHoje">Hoje</button>
          <button type="button" class="btn" data-acao="semData">Não lembro</button>
        </div>
        ${!i.dataLeitura ? `<p class="dica">Quando você terminou? Escolha a data, ou "Não lembro".</p>` : ""}
        ${i.dataInicio && i.dataLeitura ? `<p class="dica">Começou em ${fmtData(i.dataInicio)}.</p>` : ""}
      </section>`;
  }

  const pesquisa = encodeURIComponent(i.isbn || i.titulo);

  $("fichaConteudo").innerHTML = `
    ${i.capa ? `<div class="ficha-fundo" style="background-image:url('${escapar(i.capa)}')"></div>` : ""}
    <div class="ficha-corpo">
      <div class="ficha-capa t-${i.tipo} ${naoTem(i) ? "sem-ter" : ""}">${capa}</div>
      <div>
        <h2 id="fichaTitulo">${escapar(principal)}</h2>
        ${subtitulo ? `<p class="subt">${escapar(subtitulo)}</p>` : ""}
        <div class="status-botoes" role="group" aria-label="Status">${botoesStatus}</div>
        <div class="acoes-ficha">
          <span class="selo">${TIPOS[i.tipo]}${i.volume ? " #" + escapar(i.volume) : ""}</span>
          <span class="estrelas-botoes" role="group" aria-label="Nota">${botoesNota}</span>
          <button type="button" class="fav-ficha ${i.favorito ? "on" : ""}" data-favficha aria-pressed="${!!i.favorito}">♥ ${i.favorito ? "Favorito" : "Favoritar"}</button>
        </div>
        ${(i.generos || []).length ? `<div class="generos">${i.generos.map(g =>
          `<button type="button" class="genero" data-filtrar-campo="genero" data-filtrar-valor="${escapar(g)}" title="Ver itens deste gênero">${escapar(g)}</button>`).join("")}</div>` : ""}
        ${blocoLeitura}
        ${(i.tags || []).length ? `<div class="tags" style="margin-bottom:12px">${i.tags.map(t =>
          `<button type="button" class="tag" data-tag="${escapar(t)}" title="Ver itens com esta tag">${escapar(t)}</button>`).join("")}</div>` : ""}
        <dl class="dados">
          ${campos.map(([nome, valor, campo]) => `<dt>${nome}</dt><dd>${valorFicha(campo, valor)}${marca(campo)}</dd>`).join("")}
        </dl>
        ${i.obs ? `<div class="obs">${escapar(i.obs)}${marca("obs")}</div>` : ""}
        ${Object.keys(origem).length ? `<p class="dica">🌐 veio da busca online${i.fonteDados ? ` (${escapar(nomeCurto(i.fonteDados))})` : ""}
           · ✍️ digitado por você${origem.capa ? ` · capa: ${origem.capa === "online" ? "🌐 " + escapar(nomeCurto(fonteCampo("capa"))) : "✍️"}` : ""}</p>` : ""}
        ${blocoSerie}
      </div>
    </div>
    <div class="ficha-rodape">
      <a href="https://www.google.com/search?q=${pesquisa}" target="_blank" rel="noopener">Pesquisar na internet ↗</a>
      <button type="button" class="btn" data-acao="fechar">Fechar</button>
      <button type="button" class="btn" data-acao="excluir">Excluir</button>
      <button type="button" class="btn principal" data-acao="editar">Editar</button>
    </div>`;

  if (!$("ficha").open) $("ficha").showModal();
  if (!manterRolagem) $("ficha").scrollTop = 0;
}

// Salva mudanças no item aberto na ficha e redesenha tudo
async function atualizarFicha(mudancas, mensagem, comDesfazer = false) {
  const item = itens.find(x => x.id === fichaId);
  if (!item) return;
  const antes = { ...item };
  const rolagem = $("ficha").scrollTop;
  await bd.salvar({ ...item, ...mudancas });
  await recarregar();
  abrirFicha(fichaId, true);
  $("ficha").scrollTop = rolagem;
  if (!mensagem) return;
  if (!comDesfazer) return avisar(mensagem);
  avisar(mensagem, {
    texto: "Desfazer",
    acao: async () => {
      await bd.salvar(antes);
      await recarregar();
      if ($("ficha").open && fichaId === antes.id) abrirFicha(antes.id, true);
      document.dispatchEvent(new Event("itens-salvos"));
      avisar("Desfeito.");
    },
  });
}

// Regras ao trocar o status
// comData = true só no botão "Terminei!" (acabou de ler = hoje).
// Ao marcar "Lido" pelos botões de status, a data fica em branco: você escolhe
// a data certa, ou "Não lembro" — assim as estatísticas não ficam erradas.
function mudancasDeStatus(item, novo, comData = false) {
  const m = { status: novo };
  const relendo = item.status === "lendo" && item.vezesLido >= 1;   // já tinha lido antes
  if (novo === "lendo") {
    if (item.status === "lido") {
      // releitura: começa do zero, guardando que já leu (vezes lido)
      Object.assign(m, { paginaAtual: 0, dataInicio: hojeISO(), vezesLido: Math.max(1, item.vezesLido || 0) });
    } else if (!item.dataInicio) m.dataInicio = hojeISO();
  }
  if (novo === "lido") {
    if (comData && (!item.dataLeitura || relendo)) { m.dataLeitura = hojeISO(); m.dataDesconhecida = false; }
    else if (relendo) { m.dataLeitura = ""; m.dataDesconhecida = false; }   // pergunta a data da nova leitura
    if (item.paginas) m.paginaAtual = item.paginas;      // terminou = última página
    m.vezesLido = relendo ? item.vezesLido + 1 : Math.max(1, item.vezesLido || 0);
  }
  // deixou de ser "lido" (e não é releitura): apaga os restos da leitura
  if (item.status === "lido" && novo !== "lido" && novo !== "lendo") {
    Object.assign(m, { dataLeitura: "", dataDesconhecida: false, paginaAtual: null, dataInicio: null,
                       vezesLido: item.vezesLido > 1 ? item.vezesLido - 1 : null });
  }
  return m;
}

// Campos da ficha que mudam com digitação (página, total, data)
$("ficha").addEventListener("change", (e) => {
  const item = itens.find(x => x.id === fichaId);
  const n = Number(e.target.value) || 0;
  if (e.target.id === "pagTotal") atualizarFicha({ paginas: n || null });
  if (e.target.id === "pagAtual" || e.target.id === "pagSlider") {
    const pagina = Math.max(0, item.paginas ? Math.min(n, item.paginas) : n);
    atualizarFicha({ paginaAtual: pagina },
      item.paginas && pagina >= item.paginas ? "Chegou ao fim! Clique em ✅ Terminei!" : "");
  }
  if (e.target.id === "dataLido") atualizarFicha({ dataLeitura: e.target.value, dataDesconhecida: false });
});
// enquanto arrasta o controle deslizante, só atualiza o número na tela
$("ficha").addEventListener("input", (e) => {
  if (e.target.id === "pagSlider") $("pagAtual").value = e.target.value;
});

// Mostra o primeiro autor e um botão "+N" que revela os outros
// (as bases brasileiras costumam listar tradutores e letristas junto com o autor)
function listaAutores(autores, comoLink) {
  if (autores.length <= 1) return autores.map(comoLink).join("");
  return `${comoLink(autores[0])} <button type="button" class="mais-autores" data-mais-autores
    title="Mostrar todos (${autores.length})">+${autores.length - 1}</button><span hidden>, ${autores.slice(1).map(comoLink).join(", ")}</span>`;
}
// clique no "+N": troca o botão pelos nomes (vale para a ficha e para o painel da coleção)
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-mais-autores]");
  if (!b) return;
  e.stopPropagation();
  b.nextElementSibling.hidden = false;
  b.remove();
}, true);

$("ficha").addEventListener("click", async (e) => {
  // clicou fora da janela (no fundo escuro)? fecha
  if (e.target === $("ficha")) return $("ficha").close();

  const ir = e.target.closest("[data-ir]");
  if (ir) return abrirFicha(ir.dataset.ir);       // pula para outro volume

  const tag = e.target.closest("[data-tag]");
  if (tag) {                                       // clicou numa tag: filtra por ela
    $("ficha").close();
    filtrarTag(tag.dataset.tag);
    return;
  }

  const item = itens.find(x => x.id === fichaId);
  const botaoStatus = e.target.closest("[data-status]");
  if (botaoStatus && botaoStatus.dataset.status !== item.status) {
    const novo = botaoStatus.dataset.status;
    return atualizarFicha(mudancasDeStatus(item, novo, botaoStatus.hasAttribute("data-hoje")), "Status: " + STATUS[novo], true);
  }
  const nota = e.target.closest("[data-nota]");
  if (nota) {
    const n = Number(nota.dataset.nota);
    return atualizarFicha({ nota: item.nota === n ? 0 : n });   // clicar na mesma estrela tira a nota
  }
  if (e.target.closest("[data-favficha]")) return atualizarFicha({ favorito: !item.favorito });
  const mais = e.target.closest("[data-mais]");
  if (mais) {
    let pagina = (item.paginaAtual || 0) + Number(mais.dataset.mais);
    if (item.paginas) pagina = Math.min(pagina, item.paginas);
    return atualizarFicha({ paginaAtual: pagina });
  }

  const acao = e.target.dataset.acao;
  if (acao === "lidoHoje") return atualizarFicha({ dataLeitura: hojeISO(), dataDesconhecida: false });
  if (acao === "semData") return atualizarFicha({ dataLeitura: "", dataDesconhecida: true }, "Ok, sem data de leitura.");
  if (acao === "informarData") return atualizarFicha({ dataDesconhecida: false });

  // autor/editora clicáveis: fecha a ficha e mostra os livros deles
  const filtro = e.target.closest("[data-filtrar-campo]");
  if (filtro) {
    $("ficha").close();
    return filtrarPor(filtro.dataset.filtrarCampo, filtro.dataset.filtrarValor);
  }
  if (acao === "fechar") $("ficha").close();
  if (acao === "editar") {
    $("ficha").close();
    abrirFormulario(itens.find(x => x.id === fichaId));
  }
  if (acao === "excluir" && await excluirItem(fichaId)) $("ficha").close();
});

// Exclui na hora, mas guarda uma cópia: o botão "Desfazer" do aviso devolve o item.
// (Por isso não precisamos mais da caixa "Tem certeza?")
async function excluirItem(id) {
  const item = itens.find(i => i.id === id);
  if (!item) return false;
  const copia = { ...item };
  await bd.apagar(id);
  await recarregar();
  avisar(`"${item.titulo.split(": ")[0]}" excluído.`, {
    texto: "Desfazer",
    acao: async () => {
      await bd.salvar(copia);
      await recarregar();
      avisar("Item restaurado!");
    },
  });
  return true;
}

// Arruma itens com dados "tortos" (ex.: título ou ISBN que vieram como número
// de uma planilha). Só na memória: o que está salvo não muda.
const CAMPOS_TEXTO = ["titulo", "serie", "autor", "editora", "isbn", "obs", "codigoBarras", "dataLeitura", "tipo", "status"];
const CAMPOS_NUMERO = ["volume", "totalSerie", "ano", "paginas", "nota", "paginaAtual"];
function sanear(i) {
  const x = { ...i };
  for (const c of CAMPOS_TEXTO) if (x[c] !== undefined && x[c] !== null && typeof x[c] !== "string") x[c] = String(x[c]);
  for (const c of CAMPOS_NUMERO) if (typeof x[c] === "string") x[c] = x[c].trim() === "" ? null : (Number(x[c]) || null);
  for (const c of ["tags", "generos"]) if (!Array.isArray(x[c])) x[c] = x[c] ? String(x[c]).split(",").map(t => t.trim()).filter(Boolean) : [];
  if (!x.titulo) x.titulo = "(sem título)";
  return x;
}

async function recarregar() {
  itens = (await bd.listar()).map(sanear);
  desenhar();
  // se o painel da coleção estiver aberto, atualiza ele também
  if ($("colecao").open && colecaoAtual) {
    // se você estiver digitando na lista de volumes, guarda o texto para não perder
    const ativo = document.activeElement;
    const digitando = ativo?.matches?.('#colecao input[data-tv]:not([type="checkbox"])')
      ? { id: ativo.closest("tr")?.dataset.tvId, campo: ativo.dataset.tv, valor: ativo.value } : null;
    const rolagemX = $("colecao").querySelector(".tv-rolar")?.scrollLeft || 0;
    abrirColecao(colecaoAtual, true);
    const caixa = $("colecao").querySelector(".tv-rolar");
    if (caixa) caixa.scrollLeft = rolagemX;
    if (digitando) {
      const el = $("colecao").querySelector(`tr[data-tv-id="${CSS.escape(digitando.id)}"] [data-tv="${digitando.campo}"]`);
      if (el) { el.value = digitando.valor; el.focus({ preventScroll: true }); }
    }
  }
}
