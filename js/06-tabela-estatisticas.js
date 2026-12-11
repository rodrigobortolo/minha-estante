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
  ["compra",  "Comprado em", i => i.dataCompra || ""],
  ["loja",    "Loja",     i => (i.lojaCompra || "").toLowerCase()],
];

function desenharTabela() {
  let lista = itensVisiveis();
  if (lista.length === 0) return desenharGrade();      // reaproveita as mensagens de vazio

  if (colOrdem) {
    const valor = COLUNAS.find(c => c[0] === colOrdem)[2];
    lista.sort((a, b) => {
      const x = valor(a), y = valor(b);
      if ((x === "") !== (y === "")) return x === "" ? 1 : -1;     // vazios sempre no fim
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
            <td data-l="Comprado em" class="num">${i.dataCompra ? new Date(i.dataCompra + "T12:00").toLocaleDateString("pt-BR") : ""}</td>
            <td data-l="Loja">${escapar(i.lojaCompra || "")}</td>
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

// Barras por mês (12 colunas). "valores" tem 12 números; "filtro" monta o filtro de cada mês.
const NOMES_MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function barrasMes(valores, formato = (n) => n, filtro = null, rotulo = "") {
  const maior = Math.max(1, ...valores);
  return `<div class="meses">${valores.map((n, m) => `
    <button type="button" class="mes" ${n && filtro ? `data-filtrar-campo="${filtro.campo}" data-filtrar-valor="${filtro.valor(m)}"` : "disabled"}
      title="${NOMES_MES_CURTO[m]}: ${formato(n)}${rotulo}">
      <b>${n ? formato(n) : ""}</b><i style="height:${n / maior * 100}%"></i><span>${NOMES_MES_CURTO[m]}</span></button>`).join("")}
  </div>`;
}
// conta ignorando maiúsculas/acentos ("mangá" e "Mangá" contam juntos; fica o nome mais usado)
function contarSemCaixa(lista) {
  const grupos = {};
  for (const x of lista.map(v => String(v || "").trim()).filter(Boolean)) (grupos[normalizar(x)] ||= []).push(x);
  return Object.values(grupos).map(g => [contar(g)[0][0], g.length]).sort((a, b) => b[1] - a[1]);
}
const somaPreco = (lista) => lista.reduce((s, i) => s + (Number(i.preco) || 0), 0);
const valorDe = (i) => Number(i.valorEstimado) || Number(i.preco) || 0;
const reaisCurto = (n) => n >= 1000 ? "R$ " + (n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : reais.format(n);

function desenharStats() {
  const base = itens.filter(i => !filtroTipo || i.tipo === filtroTipo);
  if (base.length === 0) return desenharGrade();
  const agora = new Date();
  const ano = String(anoStats);

  // ---------- leitura ----------
  const doAno = base.filter(i => i.status === "lido" && (i.dataLeitura || "").startsWith(ano));
  const lidosSemData = base.filter(i => i.status === "lido" && !i.dataLeitura && !i.dataDesconhecida).length;
  const lidosTotal = base.filter(i => i.status === "lido").length;
  const naoLembra = base.filter(i => i.status === "lido" && i.dataDesconhecida).length;
  const paginasAno = doAno.reduce((soma, i) => soma + (i.paginas || 0), 0);
  const meta = lerMeta(anoStats);
  const pctMeta = meta ? Math.min(100, Math.round(doAno.length / meta * 100)) : 0;
  const mesesRestantes = anoStats === agora.getFullYear() ? 12 - agora.getMonth() : 0;
  const faltamMeta = Math.max(0, meta - doAno.length);
  const ritmo = meta && mesesRestantes && faltamMeta
    ? `Faltam ${faltamMeta}: cerca de ${Math.ceil(faltamMeta / mesesRestantes)} por mês até dezembro.`
    : meta && !faltamMeta ? "🎉 Meta batida!" : "";
  const lidosMes = Array(12).fill(0);
  doAno.forEach(i => lidosMes[Number(i.dataLeitura.slice(5, 7)) - 1]++);
  const anos = [...new Set([agora.getFullYear(),
    ...base.filter(i => i.dataLeitura).map(i => Number(i.dataLeitura.slice(0, 4))),
    ...base.filter(i => i.dataCompra).map(i => Number(i.dataCompra.slice(0, 4)))])].sort((a, b) => b - a);

  // ---------- gastos ----------
  const comPreco = base.filter(i => i.preco > 0);
  const gasto = somaPreco(comPreco);
  const compradosAno = comPreco.filter(i => (i.dataCompra || "").startsWith(ano));
  const gastoMes = Array(12).fill(0);
  compradosAno.forEach(i => gastoMes[Number(i.dataCompra.slice(5, 7)) - 1] += Number(i.preco));
  const gastoPor = (chave) => {
    const mapa = {};
    for (const i of comPreco) { const k = chave(i); if (k) mapa[k] = (mapa[k] || 0) + Number(i.preco); }
    return Object.entries(mapa).sort((a, b) => b[1] - a[1]).slice(0, 8);
  };

  // gasto por ano (pela data da compra)
  const gastoAno = {};
  for (const i of comPreco) if (i.dataCompra) gastoAno[i.dataCompra.slice(0, 4)] = (gastoAno[i.dataCompra.slice(0, 4)] || 0) + Number(i.preco);
  // quanto falta para completar: volumes que faltam × preço médio que você pagou na coleção
  const paraCompletar = calcularSeries().filter(s => (!filtroTipo || s.tipo === filtroTipo) && s.faltam.length)
    .map(s => {
      const pagos = s.itens.filter(i => i.preco > 0);
      return pagos.length ? [s.nome, Math.round(s.faltam.length * somaPreco(pagos) / pagos.length), s.nome, s.faltam.length] : null;
    }).filter(Boolean).sort((a, b) => b[1] - a[1]);
  const totalCompletar = paraCompletar.reduce((s, p) => s + p[1], 0);

  // ---------- leitura: pilha e lendo agora ----------
  const pilha = base.filter(i => i.status === "tenho");
  const paginasPilha = pilha.reduce((s, i) => s + (Number(i.paginas) || 0), 0);
  const lendoAgora = base.filter(i => i.status === "lendo");

  // ---------- dados preenchidos ----------
  const pct = (f) => Math.round(base.filter(f).length / base.length * 100);
  const completude = [["Capa", pct(i => i.capa)], ["Autor", pct(i => i.autor)], ["Editora", pct(i => i.editora)],
    ["Páginas", pct(i => i.paginas)], ["Ano", pct(i => i.ano)], ["Preço pago", pct(i => i.preco > 0)],
    ["Data da compra", pct(i => i.dataCompra)], ["Gêneros", pct(i => (i.generos || []).length)]];

  // ---------- valor ----------
  const comValor = base.filter(i => valorDe(i) > 0);
  const valorTotal = comValor.reduce((s, i) => s + valorDe(i), 0);
  const comEstimado = base.filter(i => i.valorEstimado > 0);
  const maisValiosos = [...comValor].sort((a, b) => valorDe(b) - valorDe(a)).slice(0, 6);

  // ---------- coleções ----------
  const series = calcularSeries().filter(s => !filtroTipo || s.tipo === filtroTipo);
  const comTotal = series.filter(s => s.total > 0 && s.itens.some(i => i.totalSerie));
  const completas = comTotal.filter(s => s.completa);
  const emDia = comTotal.filter(s => s.emDia);
  const pctMedio = comTotal.length ? Math.round(comTotal.reduce((soma, s) => soma + s.tenho.length / s.total, 0) / comTotal.length * 100) : 0;
  const maiores = [...series].sort((a, b) => b.itens.length - a.itens.length).slice(0, 8).map(s => [s.nome, s.itens.length, s.nome]);
  const faltamTotal = comTotal.reduce((soma, s) => soma + s.faltam.length, 0);

  // ---------- colecionador ----------
  const especiais = Object.entries(NOMES_ESPECIAL).map(([k, nome]) => [nome, base.filter(i => (i.especial || []).includes(k)).length, k]).filter(p => p[1]);
  const estados = Object.entries(NOMES_ESTADO).map(([k, nome]) => [nome, base.filter(i => i.estado === k).length, k]).filter(p => p[1]);

  // ---------- acervo ----------
  const paginasEstante = base.reduce((s, i) => s + (Number(i.paginas) || 0), 0);
  const decadas = contar(base.filter(i => i.ano > 1800).map(i => `${Math.floor(i.ano / 10) * 10}s`)).sort((a, b) => a[0].localeCompare(b[0]));
  const maisAntigo = [...base].filter(i => i.ano > 1800).sort((a, b) => a.ano - b.ano)[0];
  // só o 1º autor de cada item: a CBL costuma pôr tradutores e coloristas depois
  const autores = contar(base.map(i => primeiroAutor(i.autor || ""))).slice(0, 8);
  const editoras = contar(base.map(i => (i.editora || "").trim())).slice(0, 8);

  const numero = (valor, rotulo, detalhe = "") => `<div class="numero"><b>${valor}</b><span>${rotulo}</span>${detalhe ? `<small>${detalhe}</small>` : ""}</div>`;
  const semDados = (texto) => `<p class="dica">${texto}</p>`;

  $("grade").innerHTML = `
    <div class="stats">
      <section class="painel largo">
        <div class="stats-topo">
          <h3 style="margin:0">📊 Números da estante</h3>
          <label class="dica">Ano <select id="anoStats" aria-label="Ano">${anos.map(a => `<option ${a === anoStats ? "selected" : ""}>${a}</option>`).join("")}</select></label>
          <button type="button" class="btn" data-retro="abrir">✨ Retrospectiva ${agora.getFullYear()}</button>
        </div>
        <div class="numeros">
          ${numero(base.length.toLocaleString("pt-BR"), "itens na estante", `${series.length} coleções`)}
          ${numero(completas.length, "coleções completas", comTotal.length ? `${pctMedio}% completas em média` : "")}
          ${numero(paginasEstante.toLocaleString("pt-BR"), "páginas na estante", maisAntigo ? `mais antigo: ${maisAntigo.ano}` : "")}
          ${numero(gasto ? reaisCurto(gasto) : "—", "gasto total", comPreco.length ? `${comPreco.length} itens com preço` : "nenhum preço ainda")}
          ${comEstimado.length ? numero(reaisCurto(valorTotal), "valor da coleção", `${comEstimado.length} com valor estimado`)
            : numero(comPreco.length ? reais.format(gasto / comPreco.length) : "—", "preço médio", comPreco.length ? "por item com preço" : "")}
          ${numero(doAno.length, `lidos em ${ano}`, paginasAno ? `${paginasAno.toLocaleString("pt-BR")} páginas` : `${lidosTotal} lidos no total`)}
        </div>
      </section>

      <section class="painel largo">
        <h3>💰 Gastos</h3>
        ${comPreco.length ? `
          <p class="dica">Total pago: <b>${reais.format(gasto)}</b> · média <b>${reais.format(gasto / comPreco.length)}</b> por item ·
            ${comPreco.length} de ${base.length} itens com preço.
            ${comPreco.length < base.length ? `<button type="button" class="link-filtro" data-filtrar-campo="sempreco" data-filtrar-valor="">Ver os sem preço</button>` : ""}</p>
          <h4>Por mês em ${ano} <small class="dica">(pela data da compra)</small></h4>
          ${compradosAno.length ? barrasMes(gastoMes, reaisCurto, { campo: "compra", valor: (m) => `${ano}-${String(m + 1).padStart(2, "0")}` })
            : semDados(`Nenhuma compra com data em ${ano}. Preencha a <b>Data da compra</b> (dá para fazer em lote).`)}`
        : semDados(`Nenhum item tem preço ainda. O jeito mais rápido: <b>☑️ Selecionar</b> → marque uma coleção →
            <b>Editar em lote</b> → <b>Preço pago</b> (e "Dividir o preço" se foi um box).`)}
      </section>
      ${comPreco.length ? `
      ${Object.keys(gastoAno).length > 1 ? `<section class="painel"><h3>Gasto por ano</h3>${barras(Object.entries(gastoAno).sort((a, b) => b[0].localeCompare(a[0])), reaisCurto, "var(--acento)")}</section>` : ""}
      ${paraCompletar.length ? `<section class="painel"><h3>Para completar as coleções</h3>
        <p class="dica">Estimativa: volumes que faltam × o preço médio que você pagou na coleção.
          Total: <b>${reais.format(totalCompletar)}</b>${paraCompletar.length > 8 ? ` (${paraCompletar.length} coleções)` : ""}.</p>
        ${barras(paraCompletar.slice(0, 8).map(p => [`${p[0]} (${p[3]})`, p[1], p[2]]), reaisCurto, "var(--acento)", "serie")}</section>` : ""}
      <section class="painel"><h3>Gasto por coleção</h3>${barras(gastoPor(i => i.serie), reaisCurto, "var(--acento)")}</section>
      <section class="painel"><h3>Gasto por editora</h3>${barras(gastoPor(i => (i.editora || "").trim()), reaisCurto, "var(--acento)")}</section>
      <section class="painel"><h3>Gasto por tipo</h3>${barras(gastoPor(i => TIPOS[i.tipo]), reaisCurto, "var(--acento)")}</section>
      <section class="painel"><h3>Gasto por loja</h3>${barras(gastoPor(i => (i.lojaCompra || "").trim()), reaisCurto, "var(--acento)")}</section>` : ""}

      <section class="painel largo">
        <h3>💎 Valor da coleção</h3>
        ${comEstimado.length ? `
          <p class="dica">Pago: <b>${reais.format(gasto)}</b> · valor estimado hoje: <b>${reais.format(valorTotal)}</b>
            ${valorTotal - gasto > 0.5 ? ` · <b class="positivo">+${reais.format(valorTotal - gasto)}</b>` : ""}
            <br>O valor de cada item é o <b>valor estimado</b> que você informou; sem ele, conta o preço pago.</p>
          <div class="valiosos">${maisValiosos.map(i => `
            <button type="button" class="valioso" data-abrir="${i.id}"><span>${escapar(i.titulo)}</span><b>${reais.format(valorDe(i))}</b></button>`).join("")}</div>`
        : semDados(`Hoje o valor é igual ao que você pagou (${reais.format(gasto)}). Para itens que valem mais (esgotados, raros, autografados),
            informe o <b>valor estimado</b> em <b>⭐ Colecionador</b>, no item ou em lote.
            Edições especiais e estado de conservação também aparecem aqui quando você preencher.`)}
      </section>

      <section class="painel largo">
        <h3>📚 Coleções</h3>
        <p class="dica">${series.length} coleções · <b>${completas.length}</b> completas${emDia.length ? ` · <b>${emDia.length}</b> em dia (ainda saem volumes)` : ""} · ${comTotal.length - completas.length - emDia.length} incompletas
          ${series.filter(s => s.emAndamento).length ? `· ${series.filter(s => s.emAndamento).length} em publicação` : ""}
          ${faltamTotal ? `· faltam <b>${faltamTotal}</b> volumes no total` : ""}
          ${series.length - comTotal.length ? `· ${series.length - comTotal.length} sem total de volumes` : ""}</p>
      </section>
      <section class="painel"><h3>Maiores coleções</h3>${barras(maiores, n => n, "var(--acento)", "serie")}</section>
      <section class="painel"><h3>Mais perto de completar</h3>${barras(comTotal.filter(s => s.faltam.length)
        .sort((a, b) => b.tenho.length / b.total - a.tenho.length / a.total || a.faltam.length - b.faltam.length).slice(0, 8)
        .map(s => [s.nome, Math.round(s.tenho.length / s.total * 100), s.nome]), n => n + "%", "var(--acento)", "serie")}</section>

      ${especiais.length ? `<section class="painel"><h3>⭐ Edições especiais</h3>${barras(especiais, n => n, "var(--acento)", "especial")}</section>` : ""}
      ${estados.length ? `<section class="painel"><h3>Estado de conservação</h3>${barras(estados, n => n, "var(--acento)", "estado")}</section>` : ""}

      <section class="painel largo">
        <div class="meta-linha">
          <h3 style="margin:0">📖 Meta de leitura ${ano}</h3>
          <label>Meta: <input id="inputMeta" type="number" min="0" value="${meta || ""}" placeholder="Ex.: 24"></label>
        </div>
        ${meta ? `
          <div class="barra grande"><i style="width:${pctMeta}%"></i></div>
          <p class="dica"><b>${doAno.length} de ${meta}</b> (${pctMeta}%). ${ritmo}</p>`
        : `<p class="dica">Defina quantos itens quer ler em ${ano}.</p>`}
        <p class="dica">✅ ${lidosTotal} lidos no total${naoLembra ? ` · ${naoLembra} sem data lembrada` : ""}.</p>
        ${lidosSemData ? `<p class="dica">⚠️ ${lidosSemData === 1 ? "1 lido está" : lidosSemData + " lidos estão"} sem data.
          <button type="button" class="link-filtro" data-filtrar-campo="status" data-filtrar-valor="lidosemdata">Ver quais</button>
          e informe a data ou marque "Não lembro".</p>` : ""}
        <div class="pilha-leitura">
          <div><b>${pilha.length.toLocaleString("pt-BR")}</b><span>na pilha (tenho e não li)</span>
            ${paginasPilha ? `<small>${paginasPilha.toLocaleString("pt-BR")} páginas · ~${(paginasPilha / 30 / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos a 30 páginas/dia</small>` : ""}</div>
          ${lendoAgora.map(i => {
            const p = i.paginas && i.paginaAtual ? Math.min(100, Math.round(i.paginaAtual / i.paginas * 100)) : null;
            return `<button type="button" class="lendo-agora" data-abrir="${i.id}"><span>${escapar(i.titulo)}</span>
              <span class="barra"><i style="width:${p || 0}%"></i></span><small>${p !== null ? p + "%" : "sem nº de páginas"}</small></button>`;
          }).join("")}
        </div>
        <h4>Lidos por mês em ${ano}</h4>
        ${barrasMes(lidosMes, n => n, { campo: "mes", valor: (m) => `${ano}-${String(m + 1).padStart(2, "0")}` }, " lidos")}
      </section>

      <section class="painel"><h3>Por tipo</h3>
        ${barras(Object.entries(TIPOS).map(([t, nome]) => [nome, base.filter(i => i.tipo === t).length, t]).filter(p => p[1]), n => n, "var(--acento)", "tipo")}
      </section>
      <section class="painel"><h3>Por status</h3>
        ${barras(Object.entries(STATUS).map(([s, nome]) => [nome, base.filter(i => i.status === s).length, s]).filter(p => p[1]), n => n, "var(--acento)", "status")}
      </section>
      <section class="painel largo"><h3>📋 Dados preenchidos</h3>
        <p class="dica">Quanto da estante já tem cada informação. Para completar, use <b>⋯ → Arrumar a estante</b>.</p>
        <div class="completude">${completude.map(([nome, p]) => `
          <div><span>${nome}</span><span class="barra"><i style="width:${p}%"></i></span><b>${p}%</b></div>`).join("")}</div>
      </section>
      <section class="painel"><h3>Autores mais presentes <small class="dica">(1º autor)</small></h3>${barras(autores, n => n, "var(--acento)", "autor")}</section>
      <section class="painel"><h3>Editoras mais presentes</h3>${barras(editoras, n => n, "var(--acento)", "editora")}</section>
      <section class="painel"><h3>Gêneros</h3>${barras(contarSemCaixa(base.flatMap(i => i.generos || [])).slice(0, 8), n => n, "var(--acento)", "genero")}</section>
      <section class="painel"><h3>Ano da edição</h3>${decadas.length ? barras(decadas, n => n, "var(--acento)")
        : semDados("Sem anos de publicação.")}</section>
    </div>`;
}

// mudanças dentro do painel de estatísticas
$("grade").addEventListener("change", (e) => {
  if (e.target.id === "anoStats") { anoStats = Number(e.target.value); desenhar(); }
  if (e.target.id === "inputMeta") { gravarMeta(anoStats, Number(e.target.value) || 0); desenhar(); }
});
