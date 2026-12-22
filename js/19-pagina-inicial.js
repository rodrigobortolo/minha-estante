/* -----------------------------------------------------------------
   PARTE S — PÁGINA INICIAL
   O que importa agora, com as capas em destaque:
     1. a leitura atual (dá para salvar a página aqui mesmo) e as outras;
     2. próximos lançamentos;
     3. coleções em que falta pouco, com a capa do volume que falta;
     4. o que ler depois, leituras do ano e compras do ano;
     5. o que chegou por último, junto por coleção.
   É a primeira tela ao abrir o site (aba "Início" ou clicando no nome).
------------------------------------------------------------------ */
const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const milhar = (n) => n.toLocaleString("pt-BR");
const plural = (n, um, varios) => `${milhar(n)} ${n === 1 ? um : varios}`;

let sugestoes = [];          // ids sorteados em "O que ler depois?"
let editandoMeta = false;    // mostra o campo da meta de leitura

function saudacao() {
  const h = new Date().getHours();
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

// Uma capa. O título fica por baixo: se a imagem falhar, ela some e o texto aparece
function capaInicio(i, extra = "") {
  return `<span class="in-capa t-${i.tipo}"><span class="in-capa-txt">${escapar(i.titulo)}</span>
    ${i.capa ? `<img src="${escapar(i.capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${extra}</span>`;
}

const tituloCurto = (i) => i.titulo.split(": ")[0];
const pctLido = (i) => i.paginas ? Math.min(100, Math.round((i.paginaAtual || 0) / i.paginas * 100)) : 0;
const barraLeitura = (i) => `<span class="in-barra"><span style="width:${pctLido(i)}%"></span></span>`;

// [1, 2, 3, 7] → "1 a 3, 7"
function faixasDeVolumes(numeros) {
  const partes = [];
  for (const n of [...new Set(numeros)].sort((a, b) => a - b)) {
    const ultima = partes[partes.length - 1];
    if (ultima && n === ultima[1] + 1) ultima[1] = n; else partes.push([n, n]);
  }
  return partes.map(([a, b]) => a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a} a ${b}`).join(", ");
}

/* ---- 1. Leitura atual ---- */
function blocoLeituraAtual(lendo) {
  if (!lendo.length) return `<p class="in-nada">Nenhuma leitura em andamento. Abra um item e marque <b>Lendo</b> para ele aparecer aqui.</p>`;
  const [i, ...outros] = lendo;
  const detalhe = [i.volume ? `Vol. ${i.volume}` : "", primeiroAutor(i.autor)].filter(Boolean).join(" · ");
  const faltam = i.paginas ? Math.max(0, i.paginas - (i.paginaAtual || 0)) : 0;
  return `
    <div class="in-leitura ${outros.length ? "" : "so-um"}">
      <section class="in-atual">
        <button type="button" class="in-atual-capa" data-abrir="${i.id}" aria-label="Abrir ${escapar(i.titulo)}">${capaInicio(i)}</button>
        <div class="in-atual-txt">
          <span class="in-rotulo">Continue lendo</span>
          <h2>${escapar(i.titulo)}</h2>
          <p>${escapar(detalhe)}</p>
          <form id="formPagina" data-id="${i.id}" novalidate>
            ${i.paginas ? `<div class="in-progresso"><b>${pctLido(i)}%</b><span>${faltam ? `${faltam === 1 ? "falta" : "faltam"} ${plural(faltam, "página", "páginas")}` : "última página"}</span></div>
              ${barraLeitura(i)}` : ""}
            <div class="in-pagina">
              <label>Parei na página
                <input name="pagina" type="number" inputmode="numeric" min="0" ${i.paginas ? `max="${i.paginas}"` : ""} value="${i.paginaAtual || ""}" placeholder="0"></label>
              ${i.paginas ? "" : `<label>Total <input name="total" type="number" inputmode="numeric" min="1" placeholder="?"></label>`}
              <button type="submit" class="btn principal">Salvar</button>
            </div>
          </form>
        </div>
      </section>
      ${outros.length ? `
      <section class="in-cabeceira">
        <h3>Também na cabeceira</h3>
        <div class="in-fila">${outros.slice(0, 5).map(o => `
          <button type="button" class="in-livro" data-abrir="${o.id}" title="${escapar(o.titulo)}">
            ${capaInicio(o)}${barraLeitura(o)}
            <b>${escapar(tituloCurto(o))}</b>
            <small>${[o.volume ? `vol. ${o.volume}` : "", o.paginas ? pctLido(o) + "%" : o.paginaAtual ? `pág. ${o.paginaAtual} de ?` : "sem nº de páginas"].filter(Boolean).join(" · ")}</small>
          </button>`).join("")}</div>
      </section>` : ""}
    </div>`;
}

// Salva a página digitada (e o total, quando o item ainda não tem)
async function salvarPagina(form) {
  const item = itens.find(i => i.id === form.dataset.id);
  if (!item) return;
  const { pagina: campo, total: campoTotal } = form.elements;
  if (campo.value.trim() === "") return campo.focus();
  const total = item.paginas || Math.round(Number(campoTotal?.value)) || null;
  let pagina = Math.max(0, Math.round(Number(campo.value)) || 0);
  if (total) pagina = Math.min(pagina, total);
  if (pagina === (item.paginaAtual || 0) && total === (item.paginas || null)) return avisar("A página já estava salva.");

  const botao = form.querySelector("button");
  botao.disabled = true;                       // evita salvar duas vezes
  campo.blur();
  const antes = { ...item };
  const gravar = async (dados) => {
    await bd.salvar({ ...dados, atualizadoEm: Date.now() });
    await recarregar();
    document.dispatchEvent(new Event("itens-salvos"));
  };
  try {
    await gravar({ ...item, paginaAtual: pagina, paginas: total });
  } catch (erro) {
    console.warn(erro);
    botao.disabled = false;
    return avisar("Não consegui salvar a página. Tente de novo.");
  }
  if (total && pagina >= total) return avisar("Você chegou ao fim!", { texto: "Terminei hoje", acao: async () => {
    const agora = itens.find(i => i.id === item.id);
    if (!agora) return;
    await gravar({ ...agora, ...mudancasDeStatus(agora, "lido", true) });
    avisar("Marcado como lido hoje.");
  } });
  avisar(`Página ${pagina} salva.`, { texto: "Desfazer", acao: async () => { await gravar(antes); avisar("Desfeito."); } });
}

/* ---- 3. Falta pouco para completar ---- */
function blocoQuase(series) {
  const quase = series.filter(s => s.total && s.tenho.length && s.faltam.length && s.faltam.length <= 3)
    .sort((a, b) => a.faltam.length - b.faltam.length || b.total - a.total);
  const soUm = quase.filter(s => s.faltam.length === 1);
  const lista = (soUm.length >= 3 ? soUm : quase).slice(0, 6);
  if (!lista.length) return "";
  const cartoes = lista.map(s => {
    const v = s.faltam[0];
    // a capa guardada do volume que falta, ou a do item cadastrado como desejo/não tenho
    const capa = s.capasVolumes[v] || (s.itens.find(i => i.volume === v && i.capa) || {}).capa || "";
    return `
      <button type="button" class="in-livro" data-colecao="${escapar(s.chave)}" title="${escapar(s.nome)}">
        <span class="in-capa falta"><span class="in-capa-txt">Sem capa</span>
          ${capa ? `<img src="${escapar(capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
          <span class="in-num">nº ${s.faltam.join(", ")}</span></span>
        <b>${escapar(s.nome)}</b><small>${s.tenho.length} de ${s.total}</small>
      </button>`;
  }).join("");
  return secaoInicio(soUm.length >= 3 ? "Falta só um para completar" : "Quase completas",
    `<div class="in-fila seis">${cartoes}</div>`, "faltantes", "Ver todos");
}

/* ---- 4. O que ler depois, leituras e compras ---- */
// Candidatos: itens avulsos e, de cada coleção, só o próximo volume a ler
// (o 1º, ou o seguinte ao último lido). Coleção que você já está lendo fica de fora.
function candidatosLeitura(series) {
  const proximos = series.filter(s => !s.itens.some(i => i.status === "lendo")).map(s => {
    const i = s.itens.find(x => x.status === "tenho");      // já vem em ordem de volume
    const anteriorLido = i && s.itens.some(x => x.status === "lido" && x.volume === i.volume - 1);
    return i && (!i.volume || i.volume <= 1 || anteriorLido) ? i : null;
  }).filter(Boolean);
  return [...itens.filter(i => i.status === "tenho" && !chaveSerie(i.serie)), ...proximos];
}
function blocoLerDepois(series) {
  const pilha = itens.filter(i => i.status === "tenho").length;
  const candidatos = candidatosLeitura(series);
  if (!candidatos.length) return "";
  const porId = new Map(candidatos.map(i => [i.id, i]));
  sugestoes = sugestoes.filter(id => porId.has(id));        // tira o que já foi lido ou é de outro perfil
  const resto = candidatos.filter(i => !sugestoes.includes(i.id));
  while (sugestoes.length < 3 && resto.length) sugestoes.push(resto.splice(Math.floor(Math.random() * resto.length), 1)[0].id);
  return `
    <section class="in-cartao">
      <div><h3>O que ler depois?</h3><p>${plural(pilha, "item ainda não lido", "itens ainda não lidos")}</p></div>
      <div class="in-tres">${sugestoes.map(id => porId.get(id)).map(i => `
        <button type="button" class="in-livro" data-abrir="${i.id}" title="${escapar(i.titulo)}">${capaInicio(i)}<b>${escapar(tituloCurto(i))}</b></button>`).join("")}</div>
      ${candidatos.length > 3 ? `<button type="button" class="btn" data-inicio="sortear">Sortear outros</button>` : ""}
    </section>`;
}

function blocoLeituras(ano) {
  const lidos = itens.filter(i => i.status === "lido" && (i.dataLeitura || "").startsWith(String(ano)))
    .sort((a, b) => b.dataLeitura.localeCompare(a.dataLeitura));
  const meta = lerMeta(ano), n = lidos.length, ultimo = lidos[0];
  return `
    <section class="in-cartao">
      <h3>Leituras de ${ano}</h3>
      <p class="in-grande"><b>${n}</b> ${meta ? `de ${milhar(meta)} da meta` : n === 1 ? "item lido" : "itens lidos"}</p>
      ${meta ? `<span class="in-barra"><span style="width:${Math.min(100, Math.round(n / meta * 100))}%"></span></span>
        <p>${n >= meta ? "Meta batida!" : `${meta - n === 1 ? "Falta" : "Faltam"} ${milhar(meta - n)} para a meta.`}</p>` : ""}
      ${ultimo ? `<p>O último foi <button type="button" class="link-filtro" data-abrir="${ultimo.id}">${escapar(tituloCurto(ultimo))}</button>, em ${NOMES_MES[Number(ultimo.dataLeitura.slice(5, 7)) - 1]}.</p>` : ""}
      <div class="in-botoes">
        ${editandoMeta ? `<form id="formMeta" class="in-pagina" novalidate>
          <label>Quantos itens em ${ano}? <input name="meta" type="number" inputmode="numeric" min="0" value="${meta || ""}" placeholder="24"></label>
          <button type="submit" class="btn principal">Salvar</button></form>`
        : `<button type="button" class="btn ${meta ? "" : "principal"}" data-inicio="meta">${meta ? "Mudar a meta" : "Definir uma meta"}</button>`}
        <button type="button" class="btn" data-retro="abrir">Ver a retrospectiva</button>
      </div>
    </section>`;
}

function blocoCompras(ano) {
  const compras = itens.filter(i => i.preco > 0 && !i.ganhei && (i.dataCompra || "").startsWith(String(ano)));   // presentes não entram
  if (!compras.length) return "";
  const meses = Array(12).fill(0);
  for (const i of compras) meses[Number(i.dataCompra.slice(5, 7)) - 1] += Number(i.preco);
  const maior = Math.max(...meses), mesMaior = meses.indexOf(maior);
  const inteiro = (n) => "R$ " + milhar(Math.round(n));
  return `
    <section class="in-cartao">
      <h3>Compras de ${ano}</h3>
      <p class="in-grande"><b>${inteiro(somaPreco(compras))}</b></p>
      <div class="in-meses">${meses.map((v, m) => `
        <button type="button" class="${m === mesMaior ? "maior" : ""}" ${v ? `data-filtrar-campo="compra" data-filtrar-valor="${ano}-${String(m + 1).padStart(2, "0")}"` : "disabled"}
          title="${NOMES_MES[m]}: ${reais.format(v)}" aria-label="${NOMES_MES[m]}: ${reais.format(v)}">
          <i style="height:${v ? Math.max(4, Math.round(v / maior * 100)) : 2}%"></i><span>${NOMES_MES[m][0].toUpperCase()}</span></button>`).join("")}</div>
      <p>Mês com mais gasto: ${NOMES_MES[mesMaior]}, ${inteiro(maior)}</p>
    </section>`;
}

/* ---- 5. Chegaram por último: volumes da mesma coleção ficam juntos ---- */
function blocoChegaram() {
  const SEMANA = 7 * 86400000;
  const grupos = new Map();
  for (const i of itens.filter(x => !naoTem(x)).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))) {
    const chave = chaveSerie(i.serie) || i.id;
    const g = grupos.get(chave);
    if (g) { if (g[0].criadoEm - i.criadoEm <= SEMANA) g.push(i); }      // só o que entrou na mesma semana
    else if (grupos.size < 4) grupos.set(chave, [i]);
  }
  const cartoes = [...grupos].map(([chave, g]) => {
    const i = g[0], varios = g.length > 1;
    const volumes = g.map(x => x.volume).filter(v => v > 0);
    const detalhe = varios ? plural(g.length, "volume", "volumes") + (volumes.length ? `: ${faixasDeVolumes(volumes)}` : "")
      : [i.volume ? `Vol. ${i.volume}` : "", primeiroAutor(i.autor) || i.editora].filter(Boolean).join(" · ");
    return `
      <button type="button" class="in-chegou" ${varios ? `data-colecao="${escapar(chave)}"` : `data-abrir="${i.id}"`}>
        <span class="in-pilha">${g.slice(0, 3).map(x => capaInicio(x)).join("")}</span>
        <span class="in-chegou-txt"><b>${escapar(varios ? i.serie.trim() : i.titulo)}</b><small>${escapar(detalhe)}</small></span>
      </button>`;
  }).join("");
  return secaoInicio("Chegaram por último", cartoes && `<div class="in-chegaram">${cartoes}</div>`, "recentes", "Ver a estante");
}

/* ---- A página ---- */
function secaoInicio(titulo, conteudo, acao = "", textoAcao = "") {
  return conteudo ? `
    <section class="in-secao">
      <div class="in-secao-topo"><h3>${titulo}</h3>
        ${acao ? `<button type="button" class="link" data-inicio="${acao}">${textoAcao}</button>` : ""}</div>
      ${conteudo}
    </section>` : "";
}

function desenharInicio() {
  const ano = new Date().getFullYear();
  const series = calcularSeries();
  const completas = series.filter(s => s.completa).length;
  const desejos = itens.filter(i => i.status === "desejo").length;
  const lendo = itens.filter(i => i.status === "lendo").sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
  const lancamentos = series.filter(s => s.lancamento && s.lancamento.data)
    .sort((a, b) => a.lancamento.data.localeCompare(b.lancamento.data)).slice(0, 5);
  const problemas = itens.length ? analisarEstante().total : 0;
  $("contaArrumar").textContent = problemas ? `(${problemas})` : "";
  const ondeSalva = bd.nome === "nuvem" ? "salvo na nuvem" : "salvo neste aparelho";

  const numero = (acao, valor, rotulo) => `<button type="button" data-inicio="${acao}"><b>${milhar(valor)}</b> ${rotulo}</button>`;
  const blocoLanc = lancamentos.map(s => `
    <button type="button" class="in-linha" data-colecao="${escapar(s.chave)}">
      <span><b>${escapar(s.nome)}</b><small>vol. ${s.lancamento.volume || "?"}</small></span>
      <span class="in-data ${s.lancamento.data <= hojeISO() ? "saiu" : ""}">${dataCurta(s.lancamento.data)}</span>
    </button>`).join("");

  // a nuvem pode redesenhar a tela enquanto você digita: guarda o texto para não perder
  const ativo = document.activeElement;
  const formAtivo = ativo?.closest?.("#formPagina, #formMeta");
  const digitando = formAtivo && ativo.name
    ? { form: formAtivo.id, id: formAtivo.dataset.id, valores: [...formAtivo.querySelectorAll("input")].map(c => [c.name, c.value]), foco: ativo.name } : null;

  $("grade").innerHTML = itens.length ? `
    <div class="inicio">
      <div class="in-ola">
        <h2>${saudacao()}!</h2>
        <div class="in-numeros">
          ${numero("estante", itens.length, itens.length === 1 ? "item" : "itens")}
          ${numero("series", series.length, series.length === 1 ? "coleção" : "coleções")}
          ${numero("series", completas, completas === 1 ? "completa" : "completas")}
          ${desejos ? numero("desejos", desejos, desejos === 1 ? "desejo" : "desejos") : ""}
        </div>
      </div>
      ${blocoLeituraAtual(lendo)}
      ${secaoInicio("Próximos lançamentos", blocoLanc && `<div class="in-lista">${blocoLanc}</div>`)}
      ${blocoQuase(series)}
      <div class="in-cartoes">${blocoLerDepois(series)}${blocoLeituras(ano)}${blocoCompras(ano)}</div>
      ${blocoChegaram()}
      <footer class="in-rodape">Minha Estante · versão ${VERSAO_APP} (${DATA_VERSAO}) · ${ondeSalva}</footer>
    </div>` : `
    <div class="inicio">
      <div class="in-ola"><h2>${saudacao()}!</h2></div>
      <div class="vazio"><strong>Sua estante está vazia</strong>
        Comece escaneando o código de barras de um livro, ou crie uma coleção e marque os volumes que você tem.
        <div class="in-comecar">
          <button type="button" class="btn principal" data-inicio="escanear">Escanear</button>
          <button type="button" class="btn" data-inicio="novo">Adicionar</button>
          <button type="button" class="btn" data-inicio="colecao">Nova coleção</button>
        </div></div>
      <footer class="in-rodape">Minha Estante · versão ${VERSAO_APP} (${DATA_VERSAO}) · ${ondeSalva}</footer>
    </div>`;

  const form = digitando && $(digitando.form);
  if (form && form.dataset.id === digitando.id) {
    for (const [nome, valor] of digitando.valores) if (form.elements[nome]) form.elements[nome].value = valor;
    form.elements[digitando.foco]?.focus({ preventScroll: true });
  }
}

function abrirMapa() { modoColecoes = "mapa"; gravarPref("modo-colecoes", "mapa"); mudarVisao("series"); window.scrollTo(0, 0); }

$("grade").addEventListener("click", (e) => {
  if (visao !== "inicio") return;
  const acao = e.target.closest("[data-inicio]")?.dataset.inicio;
  if (!acao) return;
  if (acao === "escanear") return abrirScanner();
  if (acao === "novo") return abrirFormulario(null);
  if (acao === "colecao") return abrirNovaColecao();
  if (acao === "desejos") return filtrarPor("status", "desejo");
  if (acao === "sortear") { sugestoes = []; return desenharInicio(); }
  if (acao === "meta") { editandoMeta = true; desenharInicio(); return $("formMeta").elements.meta.focus(); }
  mudarVisao(acao === "estante" || acao === "recentes" ? "itens" : acao);    // series, faltantes
  window.scrollTo(0, 0);
});

// Enter ou "Salvar" nos dois formulários da página
$("grade").addEventListener("submit", (e) => {
  if (e.target.id === "formPagina") { e.preventDefault(); salvarPagina(e.target); }
  if (e.target.id === "formMeta") {
    e.preventDefault();
    gravarMeta(new Date().getFullYear(), Math.max(0, Math.round(Number(e.target.elements.meta.value)) || 0));
    editandoMeta = false;
    document.activeElement?.blur();
    desenharInicio();
  }
});

// clicar no nome "Minha estante" volta para o início
$("logoInicio").addEventListener("click", () => { mudarVisao("inicio"); window.scrollTo(0, 0); });

// atalhos que saíram da página e ficaram no menu ⋯
$("btnNovaColecao").addEventListener("click", () => { fecharMenu(); abrirNovaColecao(); });
$("btnMapa").addEventListener("click", () => { fecharMenu(); abrirMapa(); });
$("btnFaltantes").addEventListener("click", () => { fecharMenu(); mudarVisao("faltantes"); window.scrollTo(0, 0); });

// versão no menu ⋯
$("versaoTopo").textContent = "v" + VERSAO_APP;
$("versaoApp").textContent = `${VERSAO_APP} (${DATA_VERSAO})`;
