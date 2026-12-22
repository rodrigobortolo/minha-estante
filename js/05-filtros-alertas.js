/* -----------------------------------------------------------------
   PARTE N — FILTRAR POR AUTOR, EDITORA, MÊS, TIPO OU STATUS
   Usado ao clicar nas Estatísticas e nos nomes da ficha.
------------------------------------------------------------------ */
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function casaFiltroExtra(i) {
  const v = String(filtroExtra.valor || "").toLowerCase();
  if (filtroExtra.campo === "semcapa") return !i.capa;
  if (filtroExtra.campo === "autor")
    return (i.autor || "").split(",").some(a => a.trim().toLowerCase() === v);
  if (filtroExtra.campo === "editora") return (i.editora || "").trim().toLowerCase() === v;
  if (filtroExtra.campo === "mes") return i.status === "lido" && (i.dataLeitura || "").startsWith(filtroExtra.valor);
  if (filtroExtra.campo === "sempreco") return !(i.preco > 0) && !i.ganhei;
  if (filtroExtra.campo === "ganhei") return Boolean(i.ganhei);
  if (filtroExtra.campo === "compra") return (i.dataCompra || "").startsWith(filtroExtra.valor);
  if (filtroExtra.campo === "especial") return (i.especial || []).includes(filtroExtra.valor);
  if (filtroExtra.campo === "estado") return i.estado === filtroExtra.valor;
  if (filtroExtra.campo === "loja") return normalizar((i.lojaCompra || "").trim() || "(sem loja)") === normalizar(filtroExtra.valor) && !i.ganhei;
  return true;
}
function rotuloFiltroExtra() {
  const { campo, valor } = filtroExtra;
  if (campo === "semcapa") return "Sem capa";
  if (campo === "sempreco") return "Sem preço";
  if (campo === "ganhei") return "🎁 Ganhei de presente";
  if (campo === "compra") return valor.length === 4 ? `Comprados em ${valor}`
    : valor.length === 10 ? `Comprados em ${valor.split("-").reverse().join("/")}`
    : `Comprados em ${MESES[Number(valor.slice(5, 7)) - 1]}/${valor.slice(0, 4)}`;
  if (campo === "loja") return `Loja: ${valor}`;
  if (campo === "especial") return NOMES_ESPECIAL[valor] || valor;
  if (campo === "estado") return `Estado: ${NOMES_ESTADO[valor] || valor}`;
  if (campo === "mes") return `Lidos em ${MESES[Number(valor.slice(5, 7)) - 1]}/${valor.slice(0, 4)}`;
  return `${campo === "autor" ? "Autor" : "Editora"}: ${valor}`;
}

function filtrarPor(campo, valor) {
  visao = "itens";
  filtroSerie = "";
  if (campo === "tipo") { filtroTipo = valor; filtroExtra = null; }
  else if (campo === "serie") { filtroSerie = chaveSerie(valor); filtroExtra = null; }
  else if (campo === "status") { $("filtroStatus").value = valor; filtroExtra = null; }
  else if (campo === "genero") { desenhar(); $("filtroGenero").value = valor; filtroExtra = null; }
  else filtroExtra = { campo, valor };
  $("busca").value = "";
  desenhar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* -----------------------------------------------------------------
   PARTE L — ALERTAS: lembrete de backup
------------------------------------------------------------------ */
function desenharAlertas() {
  const alertas = [];

  // 1. Backup: nunca feito, ou há 7 dias ou mais (e não adiado)
  const ultimo = Number(lerPref("ultimo-backup")) || 0;
  const adiadoAte = Number(lerPref("adiar-backup")) || 0;
  const dias = ultimo ? diasDesde(ultimo) : null;
  if (itens.length > 0 && bd.nome !== "memória" && bd.nome !== "nuvem" && Date.now() > adiadoAte && (dias === null || dias >= 7)) {
    alertas.push(`
      <div class="alerta">
        <span>💾 ${dias === null
          ? `Você ainda não fez backup dos seus <b>${itens.length} itens</b>. Eles ficam só neste navegador.`
          : `Seu último backup foi há <b>${dias} dias</b>.`}</span>
        <button type="button" class="btn principal" data-alerta="backup">Exportar agora</button>
        <button type="button" class="link" data-alerta="adiar">Lembrar amanhã</button>
      </div>`);
  }

  // 2. Volumes da mesma obra que estão separados (ex.: "Dandadan 1" solto e a coleção "Dandadan")
  const sugestoes = sugestoesDeAgrupamento();
  if (sugestoes.length) {
    const sug = sugestoes[0];
    alertas.push(`
      <div class="alerta">
        <span>📚 <b>${escapar(sug.nome)}</b>: ${sug.mudar.length === 1 ? "1 item está separado" : sug.mudar.length + " itens estão separados"} da coleção.
          ${sugestoes.length > 1 ? `<small>(+${sugestoes.length - 1} ${sugestoes.length > 2 ? "outras sugestões" : "outra sugestão"})</small>` : ""}</span>
        <button type="button" class="btn principal" data-alerta="agrupar" data-base="${escapar(sug.base)}">Agrupar</button>
        <button type="button" class="link" data-alerta="naoAgrupar" data-base="${escapar(sug.base)}">Agora não</button>
      </div>`);
  }

  alertas.push(...alertasLancamento());      // lembretes de lançamento (18-colecoes-extra.js)
  $("alertas").innerHTML = alertas.join("");
}

$("alertas").addEventListener("click", (e) => {
  const acao = e.target.dataset.alerta;
  if (acao === "backup") $("btnExportar").click();
  if (acao === "adiar") { gravarPref("adiar-backup", Date.now() + 86400000); desenhar(); }
  if (acao === "agrupar") {
    const sug = sugestoesDeAgrupamento().find(x => x.base === e.target.dataset.base);
    if (sug) agruparSugestao(sug);
  }
  if (acao === "naoAgrupar") {
    const lista = JSON.parse(lerPref("nao-agrupar") || "[]");
    lista.push(e.target.dataset.base);
    gravarPref("nao-agrupar", JSON.stringify(lista));
    desenhar();
  }
});

/* ---- Agrupar volumes separados ----
   Junta itens da mesma obra que ficaram com nomes de série diferentes,
   ou sem série. Ex.: "Dandadan 1" (sem série), "Dandadan 2" (série
   "Dandadan 2") e a coleção "Dandadan" → tudo vira a coleção "Dandadan".
   Para comparar, usamos nomeBase() (sem acentos, pontuação e palavras
   como "volume", "livro", "edição"). */
function sugestoesDeAgrupamento() {
  const grupos = new Map();
  for (const i of itens) {
    const doTitulo = separarVolume(i.titulo);
    const nomeObra = i.serie || (doTitulo && doTitulo.serie) || "";
    const base = nomeBase(nomeObra);
    if (!base) continue;                  // livro solto, sem série e sem número: não é coleção
    if (!grupos.has(base)) grupos.set(base, []);
    grupos.get(base).push(i);
  }
  const ignorados = new Set(JSON.parse(lerPref("nao-agrupar") || "[]"));
  const sugestoes = [];
  for (const [base, lista] of grupos) {
    if (lista.length < 2 || ignorados.has(base)) continue;
    // o nome que fica é a série mais usada; se ninguém tem série, o nome tirado do título
    const maisUsada = contar(lista.map(i => (i.serie || "").trim()).filter(Boolean))[0];
    const nome = maisUsada ? maisUsada[0] : separarVolume(lista[0].titulo).serie;
    const mudar = lista.filter(i => chaveSerie(i.serie) !== chaveSerie(nome) || (!(i.volume > 0) && separarVolume(i.titulo)));
    if (mudar.length) sugestoes.push({ base, nome, lista, mudar });
  }
  return sugestoes.sort((a, b) => b.mudar.length - a.mudar.length);
}

async function agruparSugestao(sug) {
  const total = Math.max(0, ...sug.lista.map(i => i.totalSerie || 0)) || null;
  const antigos = sug.mudar.map(i => ({ ...i }));
  const novos = sug.mudar.map(i => ({
    ...i, serie: sug.nome,
    volume: i.volume > 0 ? i.volume : ((separarVolume(i.titulo) || {}).volume || i.volume || null),
    totalSerie: i.totalSerie || total,
    origem: { ...(i.origem || {}), serie: "manual" },
  }));
  await salvarLote(novos, antigos, `${novos.length} ${novos.length === 1 ? "item agrupado" : "itens agrupados"} em "${sug.nome}".`);
}
