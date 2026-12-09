/* -----------------------------------------------------------------
   PARTE R — EXTRAS DAS COLEÇÕES
   R1. Mapa das coleções (números coloridos, como numa planilha) e impressão
   R2. Nova coleção: cria a coleção e marca os volumes de uma vez
   R3. Capas: busca capas que faltam (inclusive dos volumes que você
       ainda não tem, que aparecem em preto e branco)
   R4. Próximo lançamento de uma coleção (com lembrete)
   R5. Sugestão de editora e tipo pelo começo do ISBN
------------------------------------------------------------------ */

/* ================= R1. MAPA DAS COLEÇÕES ================= */
let modoColecoes = lerPref("modo-colecoes") || "cards";   // "cards" (capas) ou "mapa" (números)
let situacaoMapa = "";      // "", "incompletas" ou "completas"
let tipoMapa = "";          // "" ou hq/manga/revista/livro

const NOMES_SITUACAO = { tenho: "Tenho", lendo: "Lendo", lido: "Lido", desejo: "Lista de desejos", naotenho: "Não tenho" };
// quando há dois itens com o mesmo número, vale o "mais avançado"
const PESO_STATUS = { lido: 4, lendo: 3, tenho: 2, desejo: 1, naotenho: 0.5 };

function seriesDoMapa() {
  const termo = $("busca").value.trim().toLowerCase();
  return calcularSeries().filter(s =>
    (!tipoMapa || s.tipo === tipoMapa) &&
    (!termo || s.nome.toLowerCase().includes(termo)) &&
    (situacaoMapa !== "incompletas" || s.faltam.length || !s.total) &&
    (situacaoMapa !== "completas" || s.completa) &&
    (situacaoMapa !== "publicacao" || s.emAndamento) &&
    (situacaoMapa !== "terminadas" || ["FINISHED", "FIXED", "CANCELLED"].includes(s.situacao)) &&
    (situacaoMapa !== "semsituacao" || !s.situacao));
}

// barra do topo da aba Coleções
function barraColecoes(qtd) {
  const opcao = (valor, texto, atual) => `<option value="${valor}" ${valor === atual ? "selected" : ""}>${texto}</option>`;
  return `
    <div class="col-barra">
      <button type="button" class="btn principal" data-colecoes="nova">+ Nova coleção</button>
      <div class="troca-visao" role="group" aria-label="Mostrar coleções como">
        <button type="button" data-colecoes="cards" class="${modoColecoes === "cards" ? "ativo" : ""}" title="Capas">▦</button>
        <button type="button" data-colecoes="mapa" class="${modoColecoes === "mapa" ? "ativo" : ""}" title="Mapa de números">🔢</button>
      </div>
      <select id="situacaoMapa" aria-label="Situação">
        ${opcao("", "Todas", situacaoMapa)}${opcao("incompletas", "Incompletas", situacaoMapa)}${opcao("completas", "Completas", situacaoMapa)}${opcao("publicacao", "Em publicação", situacaoMapa)}${opcao("terminadas", "Terminadas / fechadas", situacaoMapa)}${opcao("semsituacao", "Sem situação definida", situacaoMapa)}
      </select>
      <select id="tipoMapa" aria-label="Tipo">
        ${opcao("", "Todos os tipos", tipoMapa)}${Object.entries(TIPOS).map(([v, t]) => opcao(v, t, tipoMapa)).join("")}
      </select>
      <span class="espaco"></span>
      <span class="dica" style="margin:0">${qtd} ${qtd === 1 ? "coleção" : "coleções"}</span>
      <button type="button" class="btn" data-colecoes="imprimir">🖨️ Imprimir</button>
    </div>`;
}

// um bloco do mapa: cabeçalho com o nome e uma grade de números (10 por linha)
function blocoMapa(s) {
  const completa = s.completa;
  const celulas = [];
  for (let v = 1; v <= s.total; v++) {
    const doVolume = s.itens.filter(i => i.volume === v)
      .sort((a, b) => (PESO_STATUS[b.status] || 0) - (PESO_STATUS[a.status] || 0));
    const item = doVolume[0];
    celulas.push(item
      ? `<button type="button" class="m-cel m-${item.status}" data-abrir="${item.id}" title="Vol. ${v} · ${NOMES_SITUACAO[item.status] || ""}">${v}</button>`
      : `<button type="button" class="m-cel m-falta" data-mapa-col="${escapar(s.chave)}" data-mapa-vol="${v}" title="Vol. ${v} · falta (toque para adicionar)">${v}</button>`);
  }
  const semNumero = s.itens.filter(i => !(i.volume > 0)).length;
  return `
    <section class="m-bloco">
      <button type="button" class="m-topo ${completa ? "completa" : ""}" data-colecao="${escapar(s.chave)}">
        <b>${escapar(s.nome)}</b><span>${completa ? "✔ " : s.emDia ? "em dia · " : ""}${s.tenho.length}/${s.total || "?"}</span>
      </button>
      <div class="m-grade">${celulas.join("")}</div>
      ${semNumero ? `<p class="m-obs">+ ${semNumero} sem número</p>` : ""}
      ${s.lancamento ? `<p class="m-obs">📅 Vol. ${s.lancamento.volume || "?"} em ${dataCurta(s.lancamento.data)}</p>` : ""}
    </section>`;
}

function desenharMapa(series) {
  const n = (f) => series.reduce((soma, s) => soma + f(s), 0);
  const tem = n(s => s.tenho.length), total = n(s => s.total), faltam = n(s => s.faltam.length);
  return `
    <div class="mapa">
      <h2 class="so-impressao">Minha estante · coleções · ${new Date().toLocaleDateString("pt-BR")}</h2>
      <div class="m-legenda">
        <span><i class="m-cel m-tenho"></i>Tenho</span><span><i class="m-cel m-lendo"></i>Lendo</span>
        <span><i class="m-cel m-lido"></i>Lido</span><span><i class="m-cel m-desejo"></i>Desejo</span><span><i class="m-cel m-naotenho"></i>Não tenho</span>
        <span><i class="m-cel m-falta">7</i>Falta</span>
        <span class="m-total">${tem} de ${total} volumes · faltam ${faltam}</span>
      </div>
      <div class="m-blocos">${series.map(blocoMapa).join("")}</div>
    </div>`;
}

function dataCurta(iso) {
  if (!iso) return "";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}${a !== String(new Date().getFullYear()) ? "/" + a : ""}`;
}

function imprimirMapa() {
  if (modoColecoes !== "mapa") { modoColecoes = "mapa"; gravarPref("modo-colecoes", "mapa"); }
  desenhar();
  document.body.classList.add("imprimindo-mapa");
  setTimeout(() => window.print(), 50);
}
window.addEventListener("afterprint", () => document.body.classList.remove("imprimindo-mapa"));

$("grade").addEventListener("click", (e) => {
  if (visao !== "series") return;
  const botao = e.target.closest("[data-colecoes]");
  if (botao) {
    const acao = botao.dataset.colecoes;
    if (acao === "nova") return abrirNovaColecao();
    if (acao === "imprimir") return imprimirMapa();
    modoColecoes = acao;
    gravarPref("modo-colecoes", acao);
    return desenhar();
  }
  const falta = e.target.closest("[data-mapa-vol]");
  if (falta) {
    const s = calcularSeries().find(x => x.chave === falta.dataset.mapaCol);
    if (s) abrirFormulario(null, presetVolume(s, Number(falta.dataset.mapaVol)));
  }
});
$("grade").addEventListener("change", (e) => {
  if (e.target.id === "situacaoMapa") { situacaoMapa = e.target.value; desenhar(); }
  if (e.target.id === "tipoMapa") { tipoMapa = e.target.value; desenhar(); }
});

/* ================= R2. NOVA COLEÇÃO ================= */
// Cada volume tem um estado; tocar no número troca: falta → tenho → lido → desejo → falta
const CICLO_VOLUME = ["", "tenho", "lido", "desejo"];
const ncVolumes = new Map();     // número → status

function abrirNovaColecao() {
  const f = $("formNovaColecao");
  f.reset();
  ncVolumes.clear();
  $("ncFonte").textContent = "";
  desenharVolumesNC();
  $("novaColecao").showModal();
  setTimeout(() => f.elements.nome.focus(), 0);
}

function desenharVolumesNC() {
  const f = $("formNovaColecao");
  const total = Math.min(500, Math.max(0, Number(f.elements.total.value) || 0));
  const existente = calcularSeries().find(s => s.chave === chaveSerie(f.elements.nome.value));
  for (const v of [...ncVolumes.keys()]) if (v > total) ncVolumes.delete(v);
  const celulas = [];
  for (let v = 1; v <= total; v++) {
    const jaTem = existente && existente.itens.find(i => i.volume === v);
    celulas.push(jaTem
      ? `<span class="m-cel m-${jaTem.status} ja" title="Já cadastrado">${v}</span>`
      : `<button type="button" class="m-cel m-${ncVolumes.get(v) || "falta"}" data-nc-vol="${v}">${v}</button>`);
  }
  $("ncVolumes").innerHTML = total ? `<div class="m-grade">${celulas.join("")}</div>`
    : `<p class="dica">Informe o total de volumes para marcar quais você tem.</p>`;
  const conta = (st) => [...ncVolumes.values()].filter(x => x === st).length;
  $("ncResumo").textContent = total
    ? `Tenho ${conta("tenho") + conta("lido")} (lidos ${conta("lido")}) · desejo ${conta("desejo")}`
    : "";
  $("ncExiste").hidden = !existente;
  if (existente) $("ncExiste").textContent =
    `Já existe a coleção "${existente.nome}" com ${existente.itens.length} itens. Os volumes marcados serão adicionados a ela (os cinza já estão cadastrados).`;
}

$("formNovaColecao").addEventListener("input", (e) => {
  if (["total", "nome"].includes(e.target.name)) desenharVolumesNC();
});
$("formNovaColecao").addEventListener("click", async (e) => {
  const cel = e.target.closest("[data-nc-vol]");
  if (cel) {
    const v = Number(cel.dataset.ncVol);
    const proximo = CICLO_VOLUME[(CICLO_VOLUME.indexOf(ncVolumes.get(v) || "") + 1) % CICLO_VOLUME.length];
    proximo ? ncVolumes.set(v, proximo) : ncVolumes.delete(v);
    return desenharVolumesNC();
  }
  const acao = e.target.closest("[data-nc]")?.dataset.nc;
  if (!acao) return;
  const f = e.currentTarget;
  const total = Number(f.elements.total.value) || 0;
  if (acao === "cancelar") return $("novaColecao").close();
  if (acao === "buscar") return buscarDadosColecao();
  if (acao === "faixa") {
    const de = Math.max(1, Number(f.elements.de.value) || 1);
    const ate = Math.min(total, Number(f.elements.ate.value) || total);
    if (!total) return avisar("Informe o total de volumes primeiro.");
    for (let v = de; v <= ate; v++) f.elements.comoFaixa.value ? ncVolumes.set(v, f.elements.comoFaixa.value) : ncVolumes.delete(v);
    return desenharVolumesNC();
  }
  if (acao === "limpar") { ncVolumes.clear(); return desenharVolumesNC(); }
});

// "🌐 Buscar dados": usa a busca por título para preencher autor, editora e tipo
async function buscarDadosColecao() {
  const f = $("formNovaColecao");
  const nome = f.elements.nome.value.trim();
  if (!nome) return avisar("Digite o nome da coleção.");
  $("ncFonte").textContent = "Buscando…";
  try {
    const lista = await buscarPorTexto(nome);
    const alvo = nomeBase(nome);
    const r = lista.find(x => nomeBase((separarVolume(x.titulo) || { serie: x.titulo }).serie).includes(alvo)) || lista[0];
    if (!r) { $("ncFonte").textContent = "Não achei. Preencha à mão."; return; }
    if (!f.elements.autor.value && r.autor) f.elements.autor.value = r.autor;
    if (!f.elements.editora.value && r.editora) f.elements.editora.value = r.editora;
    f.elements.tipo.value = adivinharTipo(r);
    $("ncFonte").textContent = `Dados de "${r.titulo}" (${r.fonte}). Confira!`;
  } catch {
    $("ncFonte").textContent = "Não consegui buscar agora.";
  }
}

$("formNovaColecao").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget.elements;
  const nome = f.nome.value.trim();
  const total = Number(f.total.value) || 0;
  if (!nome) return avisar("Digite o nome da coleção.");
  if (!total) return avisar("Informe o total de volumes.");
  if (!ncVolumes.size) return avisar("Toque nos volumes que você tem (ou marque como Desejo).");
  const existente = calcularSeries().find(s => s.chave === chaveSerie(nome));
  const capas = existente ? existente.capasVolumes : {};
  const criados = [];
  for (const [v, status] of [...ncVolumes].sort((a, b) => a[0] - b[0])) {
    if (existente && existente.itens.some(i => i.volume === v)) continue;
    const item = {
      id: novoId(), titulo: `${existente ? existente.nome : nome} ${v}`, tipo: f.tipo.value,
      serie: existente ? existente.nome : nome, volume: v, totalSerie: Math.max(total, existente?.total || 0),
      autor: f.autor.value.trim(), editora: f.editora.value.trim(), status,
      nota: 0, tags: [], generos: [], capa: capas[v] || "", favorito: false, criadoEm: Date.now() + v,
      origem: { titulo: "manual", serie: "manual", volume: "manual" },
    };
    if (status === "lido") item.dataDesconhecida = true;    // não sabemos quando você leu
    criados.push(item);
  }
  // se a coleção já existia e o total mudou, atualiza o total dos outros volumes também
  const antigos = [], atualizados = [];
  if (existente && total > existente.total) {
    for (const i of existente.itens) { antigos.push({ ...i }); atualizados.push({ ...i, totalSerie: total }); }
  }
  for (const item of [...atualizados, ...criados]) await bd.salvar(item);
  $("novaColecao").close();
  visao = "series";
  await recarregar();
  avisar(`📚 ${nome}: ${criados.length} ${criados.length === 1 ? "volume adicionado" : "volumes adicionados"}.`, {
    texto: "Desfazer",
    acao: async () => {
      for (const i of criados) await bd.apagar(i.id);
      for (const i of antigos) await bd.salvar(i);
      await recarregar();
      avisar("Desfeito.");
    },
  });
  if (f.buscarCapas.checked) {
    const s = calcularSeries().find(x => x.chave === chaveSerie(existente ? existente.nome : nome));
    if (s) procurarCapasColecao(s);
  }
});

/* ================= R3. CAPAS ================= */
// Capas de volumes que você ainda não tem ficam guardadas no 1º volume da
// coleção, no campo "capasVolumes" ({ "5": "https://..." }). Assim elas vão
// para a nuvem junto. Quando você cadastra o volume, a capa já vem.
const esperar = (ms) => new Promise(r => setTimeout(r, ms));

// Procura a capa do volume "v" de uma coleção pela busca por título
async function capaDoVolume(nomeColecao, v) {
  const alvo = nomeBase(nomeColecao);
  let lista = [];
  try { lista = await buscarPorTexto(`${nomeColecao} ${v}`); } catch { return ""; }
  const certo = lista.find(r => {
    if (!r.capa) return false;
    const sv = separarVolume(r.titulo);
    if (!sv || sv.volume !== v) return false;
    const base = nomeBase(sv.serie);
    return base && (base.includes(alvo) || alvo.includes(base));
  });
  return certo ? certo.capa : "";
}

// Procura a capa de um item solto (sem coleção): ISBN primeiro, depois título igual
async function capaDoItem(i) {
  if (i.isbn) {
    const capa = await acharCapa(isbnPadrao(i.isbn)).catch(() => "");
    if (capa) return capa;
  }
  const vol = i.volume > 0 && i.serie ? i.volume : null;
  if (vol) return capaDoVolume(i.serie, vol);
  try {
    const lista = await buscarPorTexto(i.titulo + (i.autor ? " " + primeiroAutor(i.autor) : ""));
    const certo = lista.find(r => r.capa && normalizar(r.titulo) === normalizar(i.titulo));
    return certo ? certo.capa : "";
  } catch { return ""; }
}

// Enquanto procura, o aviso mostra o progresso e um botão "Parar"
let pararCapas = false;
function progressoCapas(feitos, total) {
  avisar(`🖼️ Procurando capas: ${feitos} de ${total}…`, { texto: "Parar", acao: () => { pararCapas = true; } });
}

// Todos os volumes (de 1 até o total) de uma coleção sem capa
async function procurarCapasColecao(s) {
  const semCapaItens = s.itens.filter(i => !i.capa);
  const faltando = s.faltam.filter(v => !s.itens.some(i => i.volume === v) && !s.capasVolumes[v]);
  const passos = semCapaItens.length + faltando.length;
  if (!passos) return avisar("Todos os volumes já têm capa.");
  const antigos = [], novos = [], capasNovas = {}, achados = [];
  let feitos = 0;
  pararCapas = false;
  for (const i of semCapaItens) {
    if (pararCapas) break;
    progressoCapas(++feitos, passos);
    const capa = await capaDoItem(i);
    if (capa) {
      antigos.push({ ...i });
      novos.push({ ...i, capa, origem: { ...(i.origem || {}), capa: "online" } });
      achados.push({ titulo: i.titulo, capa });
    }
    await esperar(150);
  }
  for (const v of faltando) {
    if (pararCapas) break;
    progressoCapas(++feitos, passos);
    const capa = await capaDoVolume(s.nome, v);
    if (capa) { capasNovas[v] = capa; achados.push({ titulo: `${s.nome} ${v}`, capa, naoTem: true }); }
    await esperar(150);
  }
  if (Object.keys(capasNovas).length) {
    const base = novos.find(i => i.id === itemBase(s).id) || itemBase(s);
    const atualizado = { ...base, capasVolumes: { ...(base.capasVolumes || {}), ...capasNovas } };
    if (!antigos.some(i => i.id === base.id)) antigos.push({ ...base });
    const pos = novos.findIndex(i => i.id === base.id);
    pos >= 0 ? (novos[pos] = atualizado) : novos.push(atualizado);
  }
  await terminarCapas(novos, antigos, achados, feitos, passos, s.nome);
}

// O item que guarda as capas da coleção: o volume 1 (ou o primeiro)
function itemBase(s) {
  return s.itens.find(i => i.volume === 1) || s.itens[0];
}

// Menu ⋯ → "Procurar capas que faltam": todos os itens sem capa
async function procurarCapasQueFaltam(botao) {
  const alvos = itens.filter(i => !i.capa);
  if (!alvos.length) return avisar("Todos os itens já têm capa!");
  botao.disabled = true;
  const antigos = [], novos = [], achados = [];
  let feitos = 0;
  pararCapas = false;
  for (const i of alvos) {
    if (pararCapas) break;
    progressoCapas(++feitos, alvos.length);
    const capa = await capaDoItem(i);
    if (capa) {
      antigos.push({ ...i });
      novos.push({ ...i, capa, origem: { ...(i.origem || {}), capa: "online" } });
      achados.push({ titulo: i.titulo, capa });
    }
    await esperar(150);
  }
  botao.disabled = false;
  await terminarCapas(novos, antigos, achados, feitos, alvos.length, "");
}

// Salva e mostra o RELATÓRIO: quais capas foram encontradas, e de onde
let desfazerCapas = null;
async function terminarCapas(novos, antigos, achados, feitos, total, nomeColecao) {
  for (const item of novos) await bd.salvar(item);
  if (novos.length) await recarregar();
  desfazerCapas = novos.length ? async () => {
    for (const item of antigos) await bd.salvar(item);
    await recarregar();
    avisar("Capas desfeitas.");
  } : null;
  $("aviso").classList.remove("mostrar");
  const parou = feitos < total ? ` (parei em ${feitos} de ${total})` : "";
  $("rcTitulo").textContent = nomeColecao ? `🖼️ Capas · ${nomeColecao}` : "🖼️ Capas encontradas";
  $("rcResumo").innerHTML = achados.length
    ? `Achei <b>${achados.length}</b> de ${feitos} ${feitos === 1 ? "procurada" : "procuradas"}${parou}.
       ${feitos - achados.length ? `${feitos - achados.length} continuam sem capa: as bases gratuitas não têm todas.` : ""}`
    : `Não achei nenhuma capa nas ${feitos} ${feitos === 1 ? "procurada" : "procuradas"}${parou}. As bases gratuitas não têm todas.`;
  $("rcGrade").innerHTML = achados.map(a => `
    <figure class="rc-item">
      <div class="rc-capa ${a.naoTem ? "sem-ter" : ""}"><img src="${escapar(a.capa)}" alt="" loading="lazy"></div>
      <figcaption>${escapar(a.titulo)}<small>${nomeFonteCapa(a.capa)}${a.naoTem ? " · ainda não tem" : ""}</small></figcaption>
    </figure>`).join("");
  $("relatorioCapas").querySelector('[data-rc="desfazer"]').hidden = !desfazerCapas;
  $("relatorioCapas").querySelector('[data-rc="semcapa"]').hidden = nomeColecao || !itens.some(i => !i.capa);
  $("relatorioCapas").showModal();
}
$("relatorioCapas").addEventListener("click", async (e) => {
  const acao = e.target.closest("[data-rc]")?.dataset.rc;
  if (!acao) return;
  $("relatorioCapas").close();
  if (acao === "desfazer" && desfazerCapas) { await desfazerCapas(); desfazerCapas = null; }
  if (acao === "semcapa") {
    // tira os outros filtros para mostrar TODOS os itens sem capa
    for (const id of ["filtroStatus", "filtroGenero", "filtroEditora", "filtroTag"]) $(id).value = "";
    filtroTipo = ""; filtroSerie = ""; $("busca").value = "";
    visao = "itens"; filtroExtra = { campo: "semcapa", valor: "" }; desenhar();
  }
});
$("btnCapas").addEventListener("click", (e) => { fecharMenu(); procurarCapasQueFaltam(e.currentTarget); });

/* ================= R4. PRÓXIMO LANÇAMENTO ================= */
// Fica em todos os volumes da coleção: { data: "2027-01-15", volume: 7 }
async function gravarLancamento(s, lancamento) {
  const antigos = s.itens.map(i => ({ ...i }));
  const novos = s.itens.map(i => ({ ...i, proximoLancamento: lancamento }));
  await salvarLote(novos, antigos, lancamento
    ? `📅 ${s.nome} vol. ${lancamento.volume || "?"}: ${dataCurta(lancamento.data)}.` : "Lançamento removido.");
}

function blocoLancamento(s) {
  const proximo = (s.lancamento && s.lancamento.volume) || Math.max(0, ...s.itens.map(i => i.volume || 0)) + 1;
  return `
    <div class="col-edicao">
      <label>Volume <input id="lancVol" type="number" min="1" value="${proximo}" style="width:5em"></label>
      <label>sai em <input id="lancData" type="date" value="${s.lancamento ? s.lancamento.data : ""}"></label>
      <button type="button" class="btn principal" data-col-acao="salvarLancamento">Salvar</button>
      ${s.lancamento ? `<button type="button" class="btn" data-col-acao="tirarLancamento">Remover</button>` : ""}
      <button type="button" class="btn" data-col-acao="cancelarEdicao">Cancelar</button>
      <span class="dica" style="margin:0">No dia, aparece um lembrete para você adicionar o volume.</span>
    </div>`;
}

// Lembretes que aparecem no topo (chamado por desenharAlertas)
function alertasLancamento() {
  const hoje = hojeISO();
  return calcularSeries().filter(s => s.lancamento && s.lancamento.data <= hoje).map(s => `
    <div class="alerta">
      <span>📅 Saiu <b>${escapar(s.nome)}</b> vol. ${s.lancamento.volume || "?"} (${dataCurta(s.lancamento.data)}). Já comprou?</span>
      <button type="button" class="btn principal" data-alerta="lancAdd" data-chave="${escapar(s.chave)}">Adicionar</button>
      <button type="button" class="link" data-alerta="lancOk" data-chave="${escapar(s.chave)}">Ainda não</button>
    </div>`);
}
$("alertas").addEventListener("click", (e) => {
  const acao = e.target.dataset.alerta;
  if (acao !== "lancAdd" && acao !== "lancOk") return;
  const s = calcularSeries().find(x => x.chave === e.target.dataset.chave);
  if (!s) return;
  const vol = s.lancamento.volume;
  const proximo = proximoPeriodico(s);      // coleção periódica: já agenda o próximo
  if (proximo) {
    // o volume saiu: conta como publicado (total) e marca o próximo
    const antigos = s.itens.map(i => ({ ...i }));
    const novos = s.itens.map(i => ({ ...i, proximoLancamento: proximo,
      totalSerie: s.situacao === "RELEASING" ? Math.max(i.totalSerie || 0, vol || 0) || i.totalSerie : i.totalSerie }));
    salvarLote(novos, antigos, `📅 Próximo: ${s.nome} vol. ${proximo.volume} em ${dataCurta(proximo.data)}.`);
  } else {
    gravarLancamento(s, null);   // o lembrete some nos dois casos
  }
  if (acao === "lancAdd") abrirFormulario(null, presetVolume(s, vol || s.total + 1));
});

/* ================= R5. EDITORA PELO ISBN ================= */
// O começo do ISBN identifica a editora (ex.: 978-85-65484-… = Panini).
// Procuramos nos SEUS itens quem tem o começo do ISBN mais parecido.
function sugestaoPeloISBN(isbn) {
  let alvo = isbnPadrao(isbn || "");
  if (alvo.length === 10) alvo = isbn10para13(alvo) || "";
  if (alvo.length !== 13) return null;
  const meus = itens.map(i => {
    let x = isbnPadrao(i.isbn || "");
    if (x.length === 10) x = isbn10para13(x) || "";
    return { i, x };
  }).filter(o => o.x.length === 13 && o.x !== alvo && o.i.editora);
  // do começo mais longo (12 dígitos iguais) até 8: o primeiro que bater vale
  for (let n = 12; n >= 8; n--) {
    const iguais = meus.filter(o => o.x.slice(0, n) === alvo.slice(0, n));
    if (!iguais.length) continue;
    const editoras = contar(iguais.map(o => o.i.editora.trim()));
    // só sugere se todos concordam, ou se o começo é bem longo
    if (editoras.length > 1 && n < 10) return null;
    if (n < 9 && iguais.length < 2) return null;
    return { editora: editoras[0][0], tipo: contar(iguais.map(o => o.i.tipo))[0][0], quantos: iguais.length };
  }
  return null;
}

// Preenche editora e tipo no formulário (só se a editora estiver vazia)
function aplicarSugestaoISBN(isbn) {
  const d = form.elements;
  if (d.editora.value.trim()) return "";
  const sug = sugestaoPeloISBN(isbn);
  if (!sug) return "";
  d.editora.value = sug.editora;
  if (!d.titulo.value) d.tipo.value = sug.tipo;
  return `<p class="dica">💡 Pelo começo do ISBN, parece ser da <b>${escapar(sug.editora)}</b>
    (${sug.quantos === 1 ? "1 item seu" : sug.quantos + " itens seus"} com ISBN parecido). Já preenchi a editora e o tipo.</p>`;
}
form.elements.isbn.addEventListener("change", (e) => {
  const dica = aplicarSugestaoISBN(e.target.value);
  if (dica) avisar("💡 Editora sugerida pelo ISBN: " + form.elements.editora.value);
});
