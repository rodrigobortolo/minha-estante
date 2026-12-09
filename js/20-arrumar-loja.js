/* -----------------------------------------------------------------
   PARTE T — ARRUMAR A ESTANTE e MODO LOJA
   T1. "Arrumar a estante": procura problemas (repetidos, volumes soltos,
       nomes diferentes, totais, dados faltando) e resolve com um toque.
   T2. "Modo loja": no leitor de código de barras, só CONSULTA: diz se
       você já tem, se está na lista de desejos ou se falta na coleção.
------------------------------------------------------------------ */

/* ================= T1. ARRUMAR A ESTANTE ================= */
// Problemas que você marcou como "não é problema" (ficam neste aparelho)
// (as preferências guardam texto, então a lista vai como JSON)
function lerIgnorados() {
  try { return new Set(JSON.parse(lerPref("arrumar-ignorados") || "[]")); } catch { return new Set(); }
}
function ignorarProblema(chave) {
  const lista = lerIgnorados();
  lista.add(chave);
  gravarPref("arrumar-ignorados", JSON.stringify([...lista]));
}

const maisUsado = (lista) => contar(lista)[0][0];
const temVolume = (i) => i.volume !== null && i.volume !== undefined && i.volume !== "";

function analisarEstante() {
  const ignorados = lerIgnorados();
  const series = calcularSeries();
  const P = { repetidos: [], soltos: [], nomes: [], totais: [], semVolume: [] };
  const jaVistos = new Set();
  const addRepetido = (chave, motivo, grupo) => {
    const assinatura = grupo.map(i => i.id).sort().join("|");
    if (ignorados.has(chave) || jaVistos.has(assinatura)) return;
    jaVistos.add(assinatura);
    P.repetidos.push({ chave, motivo, itens: grupo });
  };

  // 1. Repetidos: mesma coleção e volume
  for (const s of series) {
    const porVolume = {};
    for (const i of s.itens) if (temVolume(i)) (porVolume[i.volume] ||= []).push(i);
    for (const [v, grupo] of Object.entries(porVolume)) {
      if (grupo.length > 1) addRepetido(`sv:${s.chave}:${v}`, `${s.nome}: o volume ${v} aparece ${grupo.length} vezes`, grupo);
    }
  }
  // ... mesmo título, sem coleção
  const porTitulo = {};
  for (const i of itens) if (!i.serie) (porTitulo[normalizar(i.titulo)] ||= []).push(i);
  for (const [t, grupo] of Object.entries(porTitulo)) {
    if (grupo.length > 1) addRepetido(`t:${t}`, `"${grupo[0].titulo}" aparece ${grupo.length} vezes`, grupo);
  }
  // ... mesmo ISBN em itens diferentes (menos coleções em que o mesmo ISBN vale para todos os volumes)
  const porIsbn = {};
  for (const i of itens) {
    const x = isbnPadrao(i.isbn);
    if (/^97[89]\d{10}$/.test(x)) (porIsbn[x] ||= []).push(i);
  }
  for (const [x, grupo] of Object.entries(porIsbn)) {
    if (grupo.length < 2) continue;
    // (algumas coleções usam o mesmo ISBN em todos os volumes, como as Salvat
    //  impressas na Espanha: nesse caso, toque em "não é problema" uma vez)
    addRepetido(`i:${x}`, `O ISBN ${x} está em ${grupo.length} itens (um pode estar errado)`, grupo);
  }

  // 2. Volumes soltos (sem coleção, mas o título tem número)
  const porBase = new Map(series.map(s => [nomeBase(s.nome), s]));
  const soltosSemCasa = {};
  for (const i of itens) {
    if (i.serie || ignorados.has(`l:${i.id}`)) continue;
    const vol = separarVolume(i.titulo);
    if (!vol) continue;
    const casa = porBase.get(nomeBase(vol.serie));
    if (casa) P.soltos.push({ chave: `l:${i.id}`, item: i, volume: vol.volume, destino: casa });
    else (soltosSemCasa[nomeBase(vol.serie)] ||= []).push({ item: i, vol });
  }
  for (const [b, grupo] of Object.entries(soltosSemCasa)) {
    if (grupo.length < 2 || ignorados.has(`nova:${b}`)) continue;
    P.soltos.push({ chave: `nova:${b}`, novaColecao: maisUsado(grupo.map(g => g.vol.serie)), grupo });
  }

  // 3. Nomes: a mesma coleção escrita de jeitos diferentes, ou coleções com nome parecido
  for (const s of series) {
    const nomes = [...new Set(s.itens.map(i => i.serie))];
    if (nomes.length > 1 && !ignorados.has(`n:${s.chave}`)) P.nomes.push({ chave: `n:${s.chave}`, s, nomes, sugerido: maisUsado(s.itens.map(i => i.serie)) });
  }
  const gruposBase = {};
  for (const s of series) (gruposBase[nomeBase(s.nome)] ||= []).push(s);
  for (const [b, grupo] of Object.entries(gruposBase)) {
    if (grupo.length > 1 && b && !ignorados.has(`j:${b}`)) {
      grupo.sort((a, c) => c.itens.length - a.itens.length);
      P.nomes.push({ chave: `j:${b}`, juntar: grupo });
    }
  }

  // 4. Totais de volumes
  for (const s of series) {
    if (s.itens.length < 2 || ignorados.has(`tot:${s.chave}`)) continue;
    const totais = [...new Set(s.itens.map(i => i.totalSerie).filter(Boolean))];
    const maior = Math.max(0, ...s.itens.map(i => Number(i.volume) || 0));
    const tot = Math.max(0, ...totais);
    let motivo = "";
    if (!tot) motivo = "sem o total de volumes (o app não sabe o que falta)";
    else if (maior > tot) motivo = `o total é ${tot}, mas você tem o volume ${maior}`;
    else if (totais.length > 1) motivo = `os volumes têm totais diferentes (${totais.sort((a, c) => a - c).join(", ")})`;
    if (motivo) P.totais.push({ chave: `tot:${s.chave}`, s, motivo, sugerido: Math.max(tot, maior) });
  }

  // 5. Na coleção, mas sem número de volume
  for (const i of itens) {
    if (i.serie && !temVolume(i) && !ignorados.has(`sv0:${i.id}`)) P.semVolume.push({ chave: `sv0:${i.id}`, item: i });
  }

  // 6. Dados faltando (não conta como "problema", só informa)
  P.faltando = {
    capa: itens.filter(i => !i.capa).length,
    autor: itens.filter(i => !i.autor).length,
    editora: itens.filter(i => !i.editora).length,
    ano: itens.filter(i => !i.ano).length,
  };
  P.total = P.repetidos.length + P.soltos.length + P.nomes.length + P.totais.length + P.semVolume.length;
  return P;
}

let ultimaAnalise = null;
function desenharArrumar() {
  const P = ultimaAnalise = analisarEstante();
  const linhaItem = (i) => `
    <span class="ar-livro">
      <button type="button" class="link" data-abrir="${i.id}">${escapar(i.titulo)}</button>
      <small>${[i.serie && `${escapar(i.serie)}${temVolume(i) ? " · vol. " + i.volume : ""}`, i.isbn && "ISBN " + escapar(i.isbn),
        NOMES_SITUACAO[i.status], i.editora && escapar(i.editora)].filter(Boolean).join(" · ")}</small>
    </span>`;
  const ignorar = (chave) => `<button type="button" class="link ar-ignorar" data-ar="ignorar" data-chave="${escapar(chave)}">não é problema</button>`;
  const secao = (icone, titulo, explicacao, cartoes) => cartoes.length ? `
    <section class="ar-secao">
      <h3>${icone} ${titulo} <span class="ar-conta">${cartoes.length}</span></h3>
      <p class="dica">${explicacao}</p>
      ${cartoes.join("")}
    </section>` : "";

  const repetidos = P.repetidos.map((r, n) => `
    <div class="ar-cartao">
      <b>${escapar(r.motivo)}</b>
      ${r.itens.map(i => `<div class="ar-linha">${linhaItem(i)}
        <button type="button" class="btn" data-ar="excluir" data-id="${i.id}">🗑 Excluir este</button></div>`).join("")}
      ${ignorar(r.chave)}
    </div>`);

  const soltos = P.soltos.map((x, n) => x.item ? `
    <div class="ar-cartao ar-linha">
      ${linhaItem(x.item)}
      <button type="button" class="btn principal" data-ar="colocar" data-n="${n}">Pôr em ${escapar(x.destino.nome)} · vol. ${x.volume}</button>
      ${ignorar(x.chave)}
    </div>` : `
    <div class="ar-cartao">
      <b>${x.grupo.length} itens parecem ser da coleção "${escapar(x.novaColecao)}"</b>
      ${x.grupo.map(g => `<div class="ar-linha">${linhaItem(g.item)} <small>vol. ${g.vol.volume}</small></div>`).join("")}
      <button type="button" class="btn principal" data-ar="criar" data-n="${n}">Criar a coleção "${escapar(x.novaColecao)}"</button>
      ${ignorar(x.chave)}
    </div>`);

  const nomes = P.nomes.map((x, n) => x.s ? `
    <div class="ar-cartao">
      <b>${escapar(x.s.nome)}: o nome está escrito de ${x.nomes.length} jeitos</b>
      <small class="ar-nomes">${x.nomes.map(escapar).join(" · ")}</small>
      <div class="ar-linha"><input class="ar-input" id="arNome${n}" value="${escapar(x.sugerido)}" aria-label="Nome da coleção">
        <button type="button" class="btn principal" data-ar="unificar" data-n="${n}">Usar este nome em todos</button></div>
      ${ignorar(x.chave)}
    </div>` : `
    <div class="ar-cartao">
      <b>Coleções com nomes parecidos</b>
      <small class="ar-nomes">${x.juntar.map(s => `${escapar(s.nome)} (${s.itens.length})`).join(" · ")}</small>
      <div class="ar-linha"><span>Juntar tudo em</span>
        <select class="ar-input" id="arJuntar${n}">${x.juntar.map((s, k) => `<option value="${k}">${escapar(s.nome)}</option>`).join("")}</select>
        <button type="button" class="btn principal" data-ar="juntar" data-n="${n}">Juntar</button></div>
      ${ignorar(x.chave)}
    </div>`);

  const totais = P.totais.map((x, n) => `
    <div class="ar-cartao ar-linha">
      <span class="ar-livro"><button type="button" class="link" data-colecao="${escapar(x.s.chave)}">${escapar(x.s.nome)}</button>
        <small>${x.s.itens.length} itens · ${escapar(x.motivo)}</small></span>
      <label class="ar-total">Total <input type="number" min="1" id="arTotal${n}" value="${x.sugerido || ""}"></label>
      <button type="button" class="btn principal" data-ar="total" data-n="${n}">Salvar</button>
      ${ignorar(x.chave)}
    </div>`);

  const semVolume = P.semVolume.map((x, n) => `
    <div class="ar-cartao ar-linha">
      ${linhaItem(x.item)}
      <label class="ar-total">Volume <input type="number" min="0" id="arVol${n}" value="${separarVolume(x.item.titulo)?.volume ?? ""}"></label>
      <button type="button" class="btn principal" data-ar="volume" data-n="${n}">Salvar</button>
      ${ignorar(x.chave)}
    </div>`);

  const f = P.faltando;
  $("grade").innerHTML = `
    <div class="arrumar">
      <div class="ar-topo">
        <h2>🧹 Arrumar a estante</h2>
        <p>${P.total ? `Encontrei <b>${P.total}</b> ${P.total === 1 ? "coisa" : "coisas"} para conferir.` : "✨ Tudo em ordem! Nenhum problema encontrado."}
          Toda correção tem <b>Desfazer</b>.</p>
      </div>
      ${secao("👯", "Possíveis repetidos", "Se for repetido mesmo, exclua o que sobra. Se forem edições diferentes, toque em \"não é problema\".", repetidos)}
      ${secao("🧩", "Volumes fora da coleção", "Itens sem coleção, mas com número no título.", soltos)}
      ${secao("🏷️", "Nomes de coleção", "A mesma coleção escrita de jeitos diferentes atrapalha o agrupamento.", nomes)}
      ${secao("🔢", "Total de volumes", "Com o total certo, o app mostra o que falta e quando a coleção está completa.", totais)}
      ${secao("❔", "Na coleção, mas sem número", "Sem o número, o volume não aparece no mapa da coleção.", semVolume)}
      <section class="ar-secao">
        <h3>📋 Dados que faltam</h3>
        <div class="ar-faltando">
          <span><b>${f.capa}</b> sem capa</span><span><b>${f.autor}</b> sem autor</span>
          <span><b>${f.editora}</b> sem editora</span><span><b>${f.ano}</b> sem ano</span>
        </div>
        <div class="ar-linha">
          <button type="button" class="btn" data-ar="capas">🖼️ Procurar capas</button>
          <button type="button" class="btn" data-ar="completar">🌐 Completar dados online</button>
          <button type="button" class="btn" data-ar="verSemCapa">Ver os sem capa</button>
        </div>
      </section>
      ${lerIgnorados().size ? `<p class="dica">Você marcou ${lerIgnorados().size} como "não é problema".
        <button type="button" class="link" data-ar="mostrarIgnorados">Mostrar de novo</button></p>` : ""}
    </div>`;
}

// Salva itens alterados com "Desfazer" e redesenha
async function corrigir(novos, antigos, mensagem) {
  await salvarLote(novos, antigos, mensagem);
}

$("grade").addEventListener("click", async (e) => {
  if (visao !== "arrumar") return;
  const botao = e.target.closest("[data-ar]");
  if (!botao || !ultimaAnalise) return;
  const P = ultimaAnalise, n = Number(botao.dataset.n), acao = botao.dataset.ar;
  const copia = (i) => ({ ...i, origem: { ...(i.origem || {}) } });

  if (acao === "ignorar") { ignorarProblema(botao.dataset.chave); return desenhar(); }
  if (acao === "mostrarIgnorados") { gravarPref("arrumar-ignorados", "[]"); return desenhar(); }
  if (acao === "excluir") {
    const item = itens.find(i => i.id === botao.dataset.id);
    if (!item) return;
    await bd.apagar(item.id);
    await recarregar();
    return avisar(`🗑 "${item.titulo}" excluído.`, { texto: "Desfazer", acao: async () => { await bd.salvar(item); await recarregar(); } });
  }
  if (acao === "colocar") {
    const x = P.soltos[n];
    const novo = { ...copia(x.item), serie: x.destino.nome, volume: x.volume, totalSerie: x.destino.itens.find(i => i.totalSerie)?.totalSerie || x.item.totalSerie || null };
    novo.origem.serie = novo.origem.volume = "manual";
    return corrigir([novo], [x.item], `"${x.item.titulo}" agora está em ${x.destino.nome}.`);
  }
  if (acao === "criar") {
    const x = P.soltos[n];
    const novos = x.grupo.map(g => ({ ...copia(g.item), serie: x.novaColecao, volume: g.vol.volume }));
    return corrigir(novos, x.grupo.map(g => g.item), `📚 Coleção "${x.novaColecao}" criada com ${novos.length} itens.`);
  }
  if (acao === "unificar") {
    const x = P.nomes[n], nome = $(`arNome${n}`).value.trim();
    if (!nome) return avisar("Escreva o nome da coleção.");
    return corrigir(x.s.itens.map(i => ({ ...copia(i), serie: nome })), x.s.itens, `🏷️ Nome unificado: ${nome}.`);
  }
  if (acao === "juntar") {
    const x = P.nomes[n], destino = x.juntar[Number($(`arJuntar${n}`).value)];
    const total = Math.max(0, ...x.juntar.flatMap(s => s.itens.map(i => i.totalSerie || 0))) || null;
    const todos = x.juntar.flatMap(s => s.itens);
    return corrigir(todos.map(i => ({ ...copia(i), serie: destino.nome, totalSerie: total || i.totalSerie })), todos, `🏷️ Coleções juntadas em ${destino.nome}.`);
  }
  if (acao === "total") {
    const x = P.totais[n], total = Number($(`arTotal${n}`).value);
    if (!total) return avisar("Digite o total de volumes.");
    return corrigir(x.s.itens.map(i => ({ ...copia(i), totalSerie: total })), x.s.itens, `🔢 ${x.s.nome}: total ${total}.`);
  }
  if (acao === "volume") {
    const x = P.semVolume[n], valor = $(`arVol${n}`).value;
    if (valor === "") return avisar("Digite o número do volume.");
    return corrigir([{ ...copia(x.item), volume: Number(valor) }], [x.item], `"${x.item.titulo}": volume ${valor}.`);
  }
  if (acao === "capas") return procurarCapasQueFaltam(botao);
  if (acao === "completar") return completarDados(itens.filter(faltaAlgo), botao);
  if (acao === "verSemCapa") {
    for (const id of ["filtroStatus", "filtroGenero", "filtroEditora", "filtroTag"]) $(id).value = "";
    filtroTipo = ""; filtroSerie = ""; $("busca").value = "";
    visao = "itens"; filtroExtra = { campo: "semcapa", valor: "" }; desenhar();
  }
});

$("btnArrumar").addEventListener("click", () => { fecharMenu(); mudarVisao("arrumar"); window.scrollTo(0, 0); });

/* ================= T2. MODO LOJA ================= */
// No leitor: marque "🛒 Modo loja". Cada código lido só é CONSULTADO.
let ultimoNaLoja = "";
const resultadoLoja = (classe, html) => { $("lojaResultado").className = `loja-resultado ${classe}`; $("lojaResultado").innerHTML = html; $("lojaResultado").hidden = false; };

function progressoColecao(s) {
  return s ? `<small>${escapar(s.nome)}: você tem ${s.tenho.length}${s.total ? ` de ${s.total}` : ""}${s.faltam.length ? ` · faltam ${s.faltam.slice(0, 8).join(", ")}${s.faltam.length > 8 ? "…" : ""}` : " · completa"}</small>` : "";
}
const serieDoItem = (i) => i && i.serie ? calcularSeries().find(s => s.chave === chaveSerie(i.serie)) : null;

async function consultarNaLoja(codigo, extra) {
  const chave = codigo + "-" + (extra || "");
  if (chave === ultimoNaLoja) return;          // o mesmo código continua na frente da câmera
  ultimoNaLoja = chave;
  navigator.vibrate?.(80);

  // 1. Está na estante? (pelo ISBN, ou pelo código + edição, se for revista)
  let meu = null, num = null;
  if (ehISBN(codigo)) meu = itens.find(i => isbnPadrao(i.isbn) === codigo);
  else {
    num = numeroEdicao(extra);
    const conhecida = revistaConhecida(codigo);
    if (conhecida) {
      meu = num ? conhecida.doCodigo.find(i => i.volume === num) : null;
      if (!meu) {
        const s = serieDoItem(conhecida.base);
        return resultadoLoja(num ? "falta" : "duvida", num
          ? `<b>🧩 Falta na sua coleção!</b><span>${escapar(conhecida.base.serie || conhecida.base.titulo)} · edição ${num}</span>${progressoColecao(s)}
             ${botoesLoja(codigo, num)}`
          : `<b>📰 ${escapar(conhecida.base.serie || conhecida.base.titulo)}</b><span>Não consegui ler o número da edição. Mostre o número pequeno ao lado do código.</span>${progressoColecao(s)}`);
      }
    }
  }
  if (meu) {
    const s = serieDoItem(meu);
    if (naoTem(meu)) return resultadoLoja(meu.status === "desejo" ? "desejo" : "falta",
      `<b>${meu.status === "desejo" ? "⭐ Está na sua lista de desejos" : "🧩 Cadastrado como \"Não tenho\""}</b><span>${escapar(meu.titulo)}</span>${progressoColecao(s)}
       <div class="loja-botoes"><button type="button" class="btn principal" data-loja="comprei" data-id="${meu.id}">🛒 Comprei!</button></div>`);
    return resultadoLoja("tenho", `<b>✅ Você já tem</b><span>${escapar(meu.titulo)}${meu.status === "lido" ? " · lido" : meu.status === "lendo" ? " · lendo" : ""}</span>${progressoColecao(s)}`);
  }
  if (!ehISBN(codigo)) return resultadoLoja("nao", `<b>🆕 Revista que você não tem</b><span>Código ${codigo}${num ? " · edição " + num : ""}</span>${botoesLoja(codigo, num)}`);

  // 2. Não está: busca online para saber o que é e se é de uma coleção sua
  resultadoLoja("buscando", `<b>🔎 Consultando…</b><span>ISBN ${codigo}</span>`);
  let r = null;
  try { r = (await buscarPorISBN(codigo))[0] || null; } catch {}
  if (ultimoNaLoja !== chave) return;          // já leu outro código
  if (!r) return resultadoLoja("nao", `<b>❓ Não está na sua estante</b><span>Não achei este ISBN online (${codigo}).</span>${botoesLoja(codigo)}`);
  lojaResultados[codigo] = r;
  const vol = separarVolume(r.titulo);
  const s = vol ? colecaoParecida(vol.serie) : null;
  if (s && vol) {
    const tenhoVol = s.itens.find(i => i.volume === vol.volume && !naoTem(i));
    if (tenhoVol) return resultadoLoja("tenho", `<b>✅ Você já tem este volume</b><span>${escapar(s.nome)} vol. ${vol.volume} (cadastrado com outro ISBN)</span>${progressoColecao(s)}`);
    return resultadoLoja("falta", `<b>🧩 Falta na sua coleção!</b><span>${escapar(r.titulo)}</span>${progressoColecao(s)}${botoesLoja(codigo)}`);
  }
  resultadoLoja("nao", `<b>🆕 Você não tem</b><span>${escapar(r.titulo)}${r.autor ? " · " + escapar(primeiroAutor(r.autor)) : ""}</span>${botoesLoja(codigo)}`);
}

const lojaResultados = {};
function botoesLoja(codigo, num = null) {
  return `<div class="loja-botoes">
    <button type="button" class="btn" data-loja="desejo" data-codigo="${codigo}" data-num="${num || ""}">⭐ Lista de desejos</button>
    <button type="button" class="btn principal" data-loja="tenho" data-codigo="${codigo}" data-num="${num || ""}">🛒 Comprei!</button>
  </div>`;
}

$("lojaResultado").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-loja]");
  if (!b) return;
  const acao = b.dataset.loja;
  if (acao === "comprei") {
    const item = itens.find(i => i.id === b.dataset.id);
    await bd.salvar({ ...item, ...mudancasDeStatus(item, "tenho") });
    await recarregar();
    return resultadoLoja("tenho", `<b>✅ Marcado como "Tenho"</b><span>${escapar(item.titulo)}</span>`);
  }
  const codigo = b.dataset.codigo, num = Number(b.dataset.num) || null;
  let item;
  if (!ehISBN(codigo)) {
    const p = presetRevista(codigo, num);
    if (!p.serie) {                     // revista nova: precisa do nome, vai para o formulário
      fecharScanner();
      return abrirFormularioRevista(codigo, num);
    }
    item = { id: novoId(), tipo: p.tipo, titulo: p.titulo, serie: p.serie, volume: num, editora: p.editora, autor: p.autor,
      totalSerie: p.totalSerie || null, codigoBarras: codigo, capa: p.capaSugerida, nota: 0, tags: [], generos: [], favorito: false,
      criadoEm: Date.now(), origem: {} };
  } else if (lojaResultados[codigo]) {
    item = itemDoResultado(lojaResultados[codigo]);
  } else {
    fecharScanner();
    abrirFormulario(null);
    $("termoOnline").value = codigo;
    return buscarOnlineComBotao();
  }
  item.status = acao === "desejo" ? "desejo" : "tenho";
  await bd.salvar(item);
  await recarregar();
  resultadoLoja(acao === "desejo" ? "desejo" : "tenho",
    `<b>${acao === "desejo" ? "⭐ Na lista de desejos" : "✅ Adicionado à estante"}</b><span>${escapar(item.titulo)}</span>`);
});

// Os dois modos do leitor não combinam: marcar um desmarca o outro
$("modoLoja").addEventListener("change", (e) => {
  if (e.target.checked) $("modoVarios").checked = false;
  $("lojaResultado").hidden = true;
  ultimoNaLoja = "";
  statusScanner(e.target.checked ? "🛒 Modo loja: aponte para o código. Nada é salvo sem você pedir." : TEXTO_APONTE);
});
$("modoVarios").addEventListener("change", (e) => { if (e.target.checked) $("modoLoja").checked = false; });
