/* -----------------------------------------------------------------
   PARTE J — TABELA (clique no cabeçalho para ordenar)
------------------------------------------------------------------ */
// cada coluna: [chave, título, função que devolve o valor para ordenar]
const COLUNAS = [
  ["titulo",  "Título",   i => i.titulo.toLowerCase()],
  ["tipo",    "Tipo",     i => TIPOS[i.tipo]],
  ["serie",   "Série",    i => `${(i.serie || "").toLowerCase()} ${String(i.volume || 0).padStart(5, "0")}`],
  ["autor",   "Autor",    i => (i.autor || "").toLowerCase()],
  ["editora", "Editora",  i => (i.editora || "").toLowerCase()],
  ["ano",     "Ano",      i => i.ano || 0],
  ["status",  "Status",   i => i.status],
  ["nota",    "Nota",     i => i.nota || 0],
  ["preco",   "Preço",    i => i.preco || 0],
  ["leitura", "Lido em",  i => i.dataLeitura || ""],
];

function desenharTabela() {
  let lista = itensVisiveis();
  if (lista.length === 0) return desenharGrade();      // reaproveita as mensagens de vazio

  if (colOrdem) {
    const valor = COLUNAS.find(c => c[0] === colOrdem)[2];
    lista.sort((a, b) => {
      const x = valor(a), y = valor(b);
      const r = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
      return colAsc ? r : -r;
    });
  }
  const seta = (c) => c === colOrdem ? (colAsc ? " ▲" : " ▼") : "";
  const total = lista.reduce((soma, i) => soma + (i.preco || 0), 0);

  $("grade").innerHTML = `
    <div class="tabela-caixa">
      <table class="stack">
        <thead><tr><th></th>${COLUNAS.map(([c, nome]) =>
          `<th><button data-col="${c}">${nome}${seta(c)}</button></th>`).join("")}</tr></thead>
        <tbody>${lista.map(i => `
          <tr data-abrir="${i.id}" tabindex="0" class="${selecionados.has(i.id) ? "selecionado" : ""}">
            <td>${i.capa ? `<img class="mini" src="${escapar(i.capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</td>
            <td data-l="Título"><b>${i.favorito ? "♥ " : ""}${escapar(i.titulo)}</b>
              ${(i.tags || []).length ? `<div class="tags">${i.tags.map(t => `<span class="tag" data-tag="${escapar(t)}">${escapar(t)}</span>`).join("")}</div>` : ""}</td>
            <td data-l="Tipo">${TIPOS[i.tipo]}</td>
            <td data-l="Série">${i.serie ? escapar(i.serie) + (i.volume ? " #" + i.volume : "") : ""}</td>
            <td data-l="Autor">${escapar(i.autor || "")}</td>
            <td data-l="Editora">${escapar(i.editora || "")}</td>
            <td data-l="Ano" class="num">${i.ano || ""}</td>
            <td data-l="Status">${STATUS[i.status] || ""}</td>
            <td data-l="Nota" class="estrelas">${i.nota ? "★".repeat(i.nota) : ""}</td>
            <td data-l="Preço" class="num">${i.preco ? reais.format(i.preco) : ""}</td>
            <td data-l="Lido em" class="num">${i.dataLeitura ? new Date(i.dataLeitura + "T12:00").toLocaleDateString("pt-BR") : ""}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
    <p class="dica">${lista.length} itens · total pago: <b>${reais.format(total)}</b> · clique no cabeçalho para ordenar e na linha para abrir.</p>`;
}

/* -----------------------------------------------------------------
   PARTE K — ESTATÍSTICAS
   Tudo é calculado na hora a partir da lista "itens", usando
   filter (filtrar), reduce (somar) e um objeto como "contador".
------------------------------------------------------------------ */
let anoStats = new Date().getFullYear();

// Meta de leitura fica no localStorage (uma por ano). Se não der, fica na memória.
const metas = {};
function lerMeta(ano) {
  try { return Number(localStorage.getItem("minha-estante-meta-" + ano)) || metas[ano] || 0; }
  catch { return metas[ano] || 0; }
}
function gravarMeta(ano, valor) {
  metas[ano] = valor;
  try { localStorage.setItem("minha-estante-meta-" + ano, valor); } catch {}
}

// Conta quantas vezes cada valor aparece: ["a","b","a"] → [["a",2],["b",1]]
function contar(valores) {
  const contagem = {};
  for (const v of valores) if (v) contagem[v] = (contagem[v] || 0) + 1;
  return Object.entries(contagem).sort((a, b) => b[1] - a[1]);
}

// Desenha barras horizontais em HTML (a largura é uma porcentagem)
// pares: [nome, número, valorDoFiltro?]. Com "campo", cada linha vira um botão
// que mostra os itens daquele autor/editora/tipo/status.
function barras(pares, formato = (n) => n, cor = "", campo = "") {
  if (pares.length === 0) return `<p class="dica">Sem dados ainda.</p>`;
  const maior = Math.max(...pares.map(p => p[1]));
  return pares.map(([nome, n, valor = nome]) => `
    <${campo ? "button type=\"button\"" : "div"} class="linha-barra"
      ${campo ? `data-filtrar-campo="${campo}" data-filtrar-valor="${escapar(valor)}" title="Ver os itens de ${escapar(nome)}"` : ""}>
      <span>${escapar(nome)}</span>
      <span class="trilho"><i style="width:${(n / maior * 100).toFixed(1)}%;${cor ? "background:" + cor : ""}"></i></span>
      <b>${formato(n)}</b>
    </${campo ? "button" : "div"}>`).join("");
}

function desenharStats() {
  const base = itens.filter(i => !filtroTipo || i.tipo === filtroTipo);
  if (base.length === 0) return desenharGrade();

  const doAno = base.filter(i => i.status === "lido" && (i.dataLeitura || "").startsWith(anoStats));
  const lidosSemData = base.filter(i => i.status === "lido" && !i.dataLeitura && !i.dataDesconhecida).length;
  const lidosTotal = base.filter(i => i.status === "lido").length;
  const naoLembra = base.filter(i => i.status === "lido" && i.dataDesconhecida).length;
  const paginasAno = doAno.reduce((soma, i) => soma + (i.paginas || 0), 0);
  const comPreco = base.filter(i => i.preco > 0);
  const gasto = comPreco.reduce((soma, i) => soma + i.preco, 0);
  const meta = lerMeta(anoStats);
  const pctMeta = meta ? Math.min(100, Math.round(doAno.length / meta * 100)) : 0;

  // ritmo: quantos por mês faltam até dezembro (só para o ano atual)
  const agora = new Date();
  const mesesRestantes = anoStats === agora.getFullYear() ? 12 - agora.getMonth() : 0;
  const faltam = Math.max(0, meta - doAno.length);
  const ritmo = meta && mesesRestantes && faltam
    ? `Faltam ${faltam}: cerca de ${Math.ceil(faltam / mesesRestantes)} por mês até dezembro.`
    : meta && !faltam ? "🎉 Meta batida!" : "";

  // lidos por mês (0 = janeiro)
  const porMes = Array(12).fill(0);
  doAno.forEach(i => porMes[Number(i.dataLeitura.slice(5, 7)) - 1]++);
  const maxMes = Math.max(1, ...porMes);
  const nomesMes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  // anos disponíveis no seletor
  const anos = [...new Set([agora.getFullYear(), ...base.filter(i => i.dataLeitura).map(i => Number(i.dataLeitura.slice(0, 4)))])].sort((a, b) => b - a);

  const autores = contar(base.flatMap(i => (i.autor || "").split(",").map(a => a.trim()))).slice(0, 8);
  const editoras = contar(base.map(i => (i.editora || "").trim())).slice(0, 8);
  const gastoPorTipo = Object.entries(TIPOS)
    .map(([t, nome]) => [nome, base.filter(i => i.tipo === t).reduce((s, i) => s + (i.preco || 0), 0)])
    .filter(p => p[1] > 0).sort((a, b) => b[1] - a[1]);

  $("grade").innerHTML = `
    <div class="stats">
      <section class="painel largo">
        <div class="numeros">
          <div class="numero"><b>${base.length}</b><span>itens na estante</span></div>
          <div class="numero"><b>${doAno.length}</b><span>lidos em ${anoStats}</span></div>
          <div class="numero"><b>${paginasAno.toLocaleString("pt-BR")}</b><span>páginas lidas em ${anoStats}</span></div>
          <div class="numero"><b>${reais.format(gasto)}</b><span>gasto total${comPreco.length ? ` · média ${reais.format(gasto / comPreco.length)}` : ""}</span></div>
          <div class="numero"><b>${base.filter(i => i.status === "desejo").length}</b><span>na lista de desejos</span></div>
        </div>
      </section>

      <section class="painel largo">
        <div class="meta-linha">
          <h3 style="margin:0">Meta de leitura</h3>
          <select id="anoStats" aria-label="Ano">${anos.map(a => `<option ${a === anoStats ? "selected" : ""}>${a}</option>`).join("")}</select>
          <label>Meta: <input id="inputMeta" type="number" min="0" value="${meta || ""}" placeholder="Ex.: 24"></label>
        </div>
        ${meta ? `
          <div class="barra grande"><i style="width:${pctMeta}%"></i></div>
          <p class="dica"><b>${doAno.length} de ${meta}</b> (${pctMeta}%). ${ritmo}</p>`
        : `<p class="dica">Defina quantos itens quer ler em ${anoStats}.</p>`}
        <p class="dica">✅ ${lidosTotal} lidos no total${naoLembra ? ` · ${naoLembra} sem data lembrada` : ""}.</p>
        ${lidosSemData ? `<p class="dica">⚠️ ${lidosSemData === 1 ? "1 lido está" : lidosSemData + " lidos estão"} sem data.
          <button type="button" class="link-filtro" data-filtrar-campo="status" data-filtrar-valor="lidosemdata">Ver quais</button>
          e informe a data ou marque "Não lembro".</p>` : ""}
      </section>

      <section class="painel largo">
        <h3>Lidos por mês em ${anoStats} <small class="dica">· clique numa barra, autor, editora, tipo ou status para ver os itens</small></h3>
        <div class="meses">${porMes.map((n, m) => `
          <button type="button" class="mes" ${n ? `data-filtrar-campo="mes" data-filtrar-valor="${anoStats}-${String(m + 1).padStart(2, "0")}" title="Ver os lidos em ${nomesMes[m]}"` : "disabled"}>
            <b>${n || ""}</b><i style="height:${n / maxMes * 100}%"></i><span>${nomesMes[m]}</span></button>`).join("")}
        </div>
      </section>

      <section class="painel"><h3>Por tipo</h3>
        ${barras(Object.entries(TIPOS).map(([t, nome]) => [nome, base.filter(i => i.tipo === t).length, t]).filter(p => p[1]), n => n, "", "tipo")}
      </section>
      <section class="painel"><h3>Por status</h3>
        ${barras(Object.entries(STATUS).map(([s, nome]) => [nome, base.filter(i => i.status === s).length, s]).filter(p => p[1]), n => n, "var(--revista)", "status")}
      </section>
      <section class="painel"><h3>Autores mais presentes</h3>${barras(autores, n => n, "var(--livro)", "autor")}</section>
      <section class="painel"><h3>Editoras mais presentes</h3>${barras(editoras, n => n, "var(--hq)", "editora")}</section>
      <section class="painel"><h3>Gêneros</h3>${barras(contar(base.flatMap(i => i.generos || [])).slice(0, 8), n => n, "var(--revista)", "genero")}</section>
      <section class="painel"><h3>Gasto por tipo</h3>${barras(gastoPorTipo, n => reais.format(n), "#f4a100")}</section>
    </div>`;
}

// mudanças dentro do painel de estatísticas
$("grade").addEventListener("change", (e) => {
  if (e.target.id === "anoStats") { anoStats = Number(e.target.value); desenhar(); }
  if (e.target.id === "inputMeta") { gravarMeta(anoStats, Number(e.target.value) || 0); desenhar(); }
});
