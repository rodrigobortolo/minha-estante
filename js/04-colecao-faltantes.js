/* -----------------------------------------------------------------
   PARTE O — PAINEL DA COLEÇÃO
   Mostra a obra (capa do volume 1, autores, editora, sinopse) e uma
   grade com TODOS os volumes: os que você tem, os da lista de desejos
   e os que faltam (com botão para adicionar já preenchido).
------------------------------------------------------------------ */
let marcandoVolumes = false;       // modo "Marcar vários" ligado?
const volumesMarcados = new Set();  // números dos volumes marcados

// Um volume da coleção (que você tem, ou da lista de desejos)
function cardVolume(i) {
  const principal = i.titulo.split(": ")[0];
  const num = i.volume > 0 ? i.volume : null;
  const marcado = num && volumesMarcados.has(num);
  const semTer = naoTem(i) ? "sem-ter" : "";   // ainda não tem: capa em preto e branco
  return `
    <button type="button" class="vol-card ${marcado ? "marcado" : ""}" data-vol-abrir="${i.id}"
      ${marcandoVolumes && num ? `data-num="${num}"` : ""} title="${escapar(i.titulo)}">
      <div class="vol-capa t-${i.tipo} ${semTer}">${escapar(num || principal)}
        ${i.capa ? `<img src="${escapar(i.capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
      ${marcandoVolumes && num ? `<span class="marca-vol" aria-hidden="true">✓</span>` : ""}
      ${faixaStatus(i)}
      <span class="vol-num">${num ? "Vol. " + num : escapar(principal)}</span>
      <span class="vol-status">${{ tenho: "Tenho", lendo: "Lendo", lido: "Lido", desejo: "Desejo", naotenho: "Não tenho" }[i.status] || ""}${i.favorito ? " ♥" : ""}</span>
    </button>`;
}

// Um volume que falta: tocar adiciona (ou marca, no modo "Marcar vários")
// Volume que falta: ao tocar no "+", o card pergunta como cadastrar
let escolhendoVolume = null;
function cardVolumeFaltando(v, capa = "") {
  const marcado = volumesMarcados.has(v);
  if (escolhendoVolume === v && !marcandoVolumes) return `
    <div class="vol-card falta escolhendo" role="group" aria-label="Cadastrar o volume ${v} como">
      <div class="vol-escolha">
        <button type="button" class="btn principal" data-novo-vol="${v}" data-novo-status="tenho">📦 Tenho</button>
        <button type="button" class="btn" data-novo-vol="${v}" data-novo-status="naotenho">🚫 Não tenho</button>
        <button type="button" class="btn" data-novo-vol="${v}" data-novo-status="desejo">⭐ Desejo</button>
        <button type="button" class="link" data-novo-vol="cancelar">cancelar</button>
      </div>
      <span class="vol-num">Vol. ${v}</span>
      <span class="vol-status">cadastrar como…</span>
    </div>`;
  return `
    <button type="button" class="vol-card falta ${marcado ? "marcado" : ""}" data-add-vol="${v}"
      ${marcandoVolumes ? `data-num="${v}"` : ""} title="Adicionar o volume ${v}">
      <div class="vol-capa ${capa ? "sem-ter" : ""}">+${capa ? `<img src="${escapar(capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
      ${marcandoVolumes ? `<span class="marca-vol" aria-hidden="true">✓</span>` : ""}
      <span class="vol-num">Vol. ${v}</span>
      <span class="vol-status">falta</span>
    </button>`;
}

function abrirColecao(chave, manterRolagem = false) {
  if (chave !== colecaoAtual && !manterRolagem) { modoColecao = ""; marcandoVolumes = false; volumesMarcados.clear(); }
  const s = calcularSeries().find(x => x.chave === chave);
  if (!s) { if ($("colecao").open) $("colecao").close(); return; }
  colecaoAtual = chave;

  const unicos = (lista) => [...new Set(lista.map(x => (x || "").trim()).filter(Boolean))];
  const autores = unicos(s.itens.flatMap(i => (i.autor || "").split(",")));
  const editoras = unicos(s.itens.map(i => i.editora));
  // gêneros sem repetir "Mangá" e "mangá"
  const generos = [...new Map(s.itens.flatMap(i => i.generos || []).map(g => (g || "").trim()).filter(Boolean)
    .map(g => [normalizar(g), g])).values()];
  const notas = s.itens.map(i => i.nota).filter(Boolean);
  const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 0;
  const lidos = s.itens.filter(i => i.status === "lido").length;
  const primeiro = s.itens.find(i => i.volume === 1) || s.itens[0];
  const sinopse = (s.itens.find(i => i.sinopseColecao) || {}).sinopseColecao || primeiro.obs || (s.itens.find(i => i.obs) || {}).obs || "";
  const pct = s.total ? Math.round(s.tenho.length / s.total * 100) : 100;
  // próximo volume = o primeiro número que ainda não tem nenhum item (nem na lista de desejos)
  const semItem = s.faltam.filter(v => !s.itens.some(i => i.volume === v));
  const proximo = semItem[0] || s.total + 1;
  const link = (campo, v) => `<button type="button" class="link-filtro" data-filtrar-campo="${campo}" data-filtrar-valor="${escapar(v)}">${escapar(v)}</button>`;

  // um card para cada número de 1 até o total; os que faltam ficam tracejados
  const blocos = [];
  for (let v = 1; v <= s.total; v++) {
    const doVolume = s.itens.filter(i => i.volume === v);
    if (doVolume.length) doVolume.forEach(i => blocos.push(cardVolume(i)));
    else blocos.push(cardVolumeFaltando(v, s.capasVolumes[v]));
  }
  s.itens.filter(i => !(i.volume > 0)).forEach(i => blocos.push(cardVolume(i)));   // sem número

  const resumo = [`<b>${s.tenho.length} de ${s.total || "?"}</b>`, `${lidos} ${lidos === 1 ? "lido" : "lidos"}`];
  if (s.faltam.length) resumo.push(`faltam ${faixas(s.faltam)}`); else resumo.push(s.emDia ? "em dia" : "completa");
  if (media) resumo.push(`★ ${media.toFixed(1).replace(".", ",")}`);
  const situacoes = { FINISHED: "🏁 série terminada", RELEASING: "📖 em publicação", HIATUS: "⏸️ em hiato", CANCELLED: "✖️ cancelada", FIXED: "🔒 quantidade fixa" };
  if (situacoes[s.situacao]) resumo.push(situacoes[s.situacao] + (s.periodicidade && s.periodicidade !== "irregular" ? ` (${s.periodicidade})` : ""));
  else if (s.finalizada === true) resumo.push("🏁 série finalizada");
  else if (s.finalizada === false) resumo.push("📖 em publicação");
  if (s.lancamento) resumo.push(`📅 vol. ${s.lancamento.volume || "?"} em ${dataCurta(s.lancamento.data)}`);

  $("colecaoConteudo").innerHTML = `
    <div class="col-topo">
      ${s.capa ? `<div class="col-fundo ${s.capaSemTer ? "sem-ter" : ""}" style="background-image:url('${escapar(s.capa)}')"></div>` : ""}
      <div class="col-topo-conteudo">
        <div class="ficha-capa t-${s.tipo} ${s.capaSemTer ? "sem-ter" : ""}">${escapar(s.nome)}
          ${s.capa ? `<img src="${escapar(s.capa)}" alt="Capa de ${escapar(s.nome)}" onerror="this.remove()">` : ""}</div>
        <div>
          <h2 id="colTitulo">${escapar(s.nome)}</h2>
          <p>${[autores.length ? listaAutores(autores, a => link("autor", a)) : "", editoras.map(e => link("editora", e)).join(", ")]
              .filter(Boolean).join(" · ")}</p>
          <div class="barra grande"><i style="width:${pct}%"></i></div>
          <p class="col-resumo">${resumo.join(" · ")}</p>
        </div>
      </div>
    </div>
    <div class="col-corpo">
      ${sinopse ? `<p class="sinopse" data-col-acao="sinopse" title="Toque para ler tudo">${escapar(sinopse)}</p>` : ""}
      ${generos.length ? `<div class="generos">${generos.map(g =>
        `<button type="button" class="genero" data-filtrar-campo="genero" data-filtrar-valor="${escapar(g)}">${escapar(g)}</button>`).join("")}</div>` : ""}
      <div class="col-controles">
        <button type="button" class="btn principal" data-col-acao="proximo">+ Volume ${proximo}</button>
        <button type="button" class="btn" data-col-acao="marcar" aria-pressed="${marcandoVolumes}">☑️ Marcar vários</button>
        <span class="espaco"></span>
        <details class="menu col-menu">
          <summary class="btn-icone" aria-label="Mais opções da coleção" title="Mais opções">⋯</summary>
          <div class="menu-lista">
            <button type="button" data-col-acao="total">🔢 Total de volumes (${s.total || "?"})</button>
            <button type="button" data-col-acao="situacao">📌 Situação da coleção</button>
            <button type="button" data-col-acao="lancamento">📅 Próximo lançamento</button>
            <button type="button" data-col-acao="capas">🖼️ Procurar capas</button>
            <button type="button" data-col-acao="anilist">🎌 Dados do AniList</button>
            <button type="button" data-col-acao="renomear">✏️ Renomear coleção</button>
            <button type="button" data-col-acao="juntar">🔗 Juntar com outra coleção</button>
            <button type="button" data-col-acao="grade">📚 Ver volumes na estante</button>
          </div>
        </details>
      </div>
      ${blocoEdicaoColecao(s)}
      <div class="vol-grade">${blocos.join("")}</div>
    </div>
    ${marcandoVolumes ? barraMarcar(s) : `
    <div class="ficha-rodape">
      <span class="dica" style="margin:0 auto 0 0">Toque num volume para abrir · no + para adicionar.</span>
      <button type="button" class="btn" data-col-acao="fechar">Fechar</button>
    </div>`}`;

  const painel = $("colecao");
  const rolagem = painel.scrollTop;
  if (!painel.open) painel.showModal();
  painel.scrollTop = manterRolagem ? rolagem : 0;
}

/* ---- Marcar vários volumes de uma vez ----
   Ex.: "tenho do 1 ao 12" ou "li do 1 ao 5". Volumes que faltam e são
   marcados como "Tenho/Lido/Desejo" viram itens novos na estante. */
function barraMarcar(s) {
  const n = volumesMarcados.size;
  return `
    <div class="barra-marcar">
      <div class="faixa-sel">Do <input id="marcarDe" type="number" min="1" value="1" aria-label="Do volume">
        ao <input id="marcarAte" type="number" min="1" value="${s.total || 1}" aria-label="Até o volume">
        <button type="button" class="btn" data-col-acao="marcarFaixa">Marcar</button>
        <button type="button" class="link" data-col-acao="marcarNenhum">limpar</button></div>
      <b>${n === 1 ? "1 marcado" : n + " marcados"}</b>
      <button type="button" class="btn" data-aplicar="tenho">📦 Tenho</button>
      <button type="button" class="btn" data-aplicar="lido">✅ Lido</button>
      <button type="button" class="btn" data-aplicar="desejo">⭐ Desejo</button>
      <button type="button" class="btn" data-aplicar="naotenho">🚫 Não tenho</button>
      <button type="button" class="btn" data-col-acao="editarMarcados" title="Editar editora, autor, ano, gêneros, tags… dos marcados">✏️ Editar</button>
      <button type="button" class="btn" data-col-acao="marcar">Cancelar</button>
    </div>`;
}

async function aplicarMarcados(s, status) {
  if (!volumesMarcados.size) return avisar("Marque pelo menos um volume.");
  const antigos = [], novos = [], criados = [];
  const base = presetVolume(s, 0);
  for (const v of [...volumesMarcados].sort((a, b) => a - b)) {
    const doVolume = s.itens.filter(i => i.volume === v);
    if (doVolume.length) {
      for (const i of doVolume) {
        if (i.status === status) continue;
        antigos.push({ ...i });
        novos.push({ ...i, ...mudancasDeStatus(i, status) });
      }
    } else {
      // volume que faltava: cria o item já com os dados da coleção
      criados.push({
        id: novoId(), titulo: `${s.nome} ${v}`, tipo: base.tipo, serie: s.nome, volume: v,
        totalSerie: s.total > 1 ? s.total : null, autor: base.autor, editora: base.editora,
        status, nota: 0, tags: [], generos: [], capa: s.capasVolumes[v] || "", favorito: false, criadoEm: Date.now() + v,
        origem: { titulo: "manual", serie: "manual", volume: "manual" },
      });
    }
  }
  if (!novos.length && !criados.length) return avisar("Esses volumes já estavam assim.");
  for (const item of [...novos, ...criados]) await bd.salvar(item);
  marcandoVolumes = false;
  volumesMarcados.clear();
  await recarregar();
  const partes = [];
  if (novos.length) partes.push(`${novos.length} ${novos.length === 1 ? "atualizado" : "atualizados"}`);
  if (criados.length) partes.push(`${criados.length} ${criados.length === 1 ? "adicionado" : "adicionados"}`);
  avisar(`Volumes: ${partes.join(", ")}.`, {
    texto: "Desfazer",
    acao: async () => {
      for (const i of antigos) await bd.salvar(i);
      for (const i of criados) await bd.apagar(i.id);
      await recarregar();
      avisar("Desfeito.");
    },
  });
}

/* ---- Renomear e juntar coleções ----
   Uma coleção é só o campo "Série" igual em vários itens. Então:
   • renomear = trocar a série de todos os itens dela;
   • juntar   = trocar a série dos itens de uma pela série da outra. */
let modoColecao = "";      // "", "renomear" ou "juntar"

// Nome "base" para comparar coleções: sem acentos, pontuação e palavras comuns.
// "Conan, o Bárbaro: livro" e "Conan: o bárbaro livro" → "conanbarbaro"
const PALAVRAS_IGNORAR = new Set(["o", "a", "os", "as", "de", "da", "do", "das", "dos", "e", "the",
  "livro", "livros", "vol", "volume", "volumes", "edicao", "ed", "colecao", "serie", "tomo"]);
function nomeBase(nome) {
  return String(nome ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .split(/[^a-z0-9]+/).filter(p => p && !PALAVRAS_IGNORAR.has(p)).join("");
}
function parecidas(a, b) {
  const x = nomeBase(a.nome), y = nomeBase(b.nome);
  return x && y && (x === y || (Math.min(x.length, y.length) >= 5 && (x.startsWith(y) || y.startsWith(x))));
}

function blocoEdicaoColecao(s) {
  if (modoColecao === "lancamento") return blocoLancamento(s);
  if (modoColecao === "anilist") return blocoAnilist(s);
  if (modoColecao === "situacao") return blocoSituacao(s);
  if (modoColecao === "total") return `
    <div class="col-edicao">
      <label>Total de volumes da coleção: <input id="colTotal" type="number" min="1" value="${s.total || ""}" aria-label="Total de volumes"></label>
      <button type="button" class="btn" data-col-acao="cancelarEdicao">Pronto</button>
      <span class="dica" style="margin:0">Vale para todos os volumes. Os que faltam aparecem com +.</span>
    </div>`;
  if (modoColecao === "renomear") return `
    <div class="col-edicao">
      <label>Novo nome: <input id="colNovoNome" value="${escapar(s.nome)}" aria-label="Novo nome da coleção"></label>
      <button type="button" class="btn principal" data-col-acao="salvarNome">Salvar</button>
      <button type="button" class="btn" data-col-acao="cancelarEdicao">Cancelar</button>
      <span class="dica" style="margin:0">Muda a série dos ${s.itens.length} itens desta coleção.</span>
    </div>`;
  if (modoColecao === "juntar") {
    const outras = calcularSeries().filter(x => x.chave !== s.chave)
      .sort((a, b) => (parecidas(s, b) - parecidas(s, a)) || a.nome.localeCompare(b.nome, "pt-BR"));
    if (!outras.length) return `<p class="dica">Não há outra coleção para juntar.</p>`;
    return `
      <div class="col-edicao">
        <label>Juntar com:
          <select id="colJuntarCom">${outras.map(x =>
            `<option value="${escapar(x.chave)}">${parecidas(s, x) ? "⭐ " : ""}${escapar(x.nome)} (${x.itens.length})</option>`).join("")}</select></label>
        <button type="button" class="btn principal" data-col-acao="confirmarJuntar">Juntar</button>
        <button type="button" class="btn" data-col-acao="cancelarEdicao">Cancelar</button>
        <span class="dica" style="margin:0">Os ${s.itens.length} itens desta coleção passam para a escolhida. ⭐ = nome parecido.</span>
      </div>`;
  }
  return "";
}

async function renomearColecao(s, novoNome) {
  const antigos = s.itens.map(i => ({ ...i }));
  const novos = s.itens.map(i => ({ ...i, serie: novoNome, origem: { ...(i.origem || {}), serie: "manual" } }));
  modoColecao = "";
  colecaoAtual = chaveSerie(novoNome);
  await salvarLote(novos, antigos, `Coleção renomeada para "${novoNome}".`);
}

// Junta "origem" dentro de "destino" (o nome e o total do destino ficam valendo)
async function juntarColecoes(origem, destino) {
  const total = Math.max(origem.total || 0, destino.total || 0) || null;
  const mexer = [...origem.itens, ...destino.itens];
  const antigos = mexer.map(i => ({ ...i }));
  const novos = mexer.map(i => ({ ...i, serie: destino.nome, totalSerie: total,
    origem: { ...(i.origem || {}), serie: "manual" } }));
  modoColecao = "";
  colecaoAtual = destino.chave;
  await salvarLote(novos, antigos, `"${origem.nome}" juntada com "${destino.nome}".`);
}

// Valores para começar um volume novo desta coleção (copiados dos outros volumes)
function presetVolume(s, volume) {
  const base = s.itens.find(i => i.volume === 1) || s.itens[0];
  return {
    tipo: base.tipo, serie: s.nome, volume, totalSerie: s.total > 1 ? s.total : "",
    titulo: volume ? `${s.nome} ${volume}` : "",           // o título acompanha se você mudar o volume
    autor: base.autor || "", editora: base.editora || "", status: "tenho",
    capaSugerida: (s.capasVolumes || {})[volume] || "",
  };
}

$("colecao").addEventListener("click", async (e) => {
  if (e.target === $("colecao")) return $("colecao").close();     // clicou fora
  const s = calcularSeries().find(x => x.chave === colecaoAtual);
  if (!s) return;

  // menu ⋯ da coleção: fecha depois de escolher
  if (e.target.closest(".col-menu .menu-lista button")) e.target.closest("details").removeAttribute("open");

  // modo "Marcar vários": tocar num volume marca/desmarca
  const marcar = e.target.closest("[data-num]");
  if (marcar && marcandoVolumes) {
    const n = Number(marcar.dataset.num);
    volumesMarcados.has(n) ? volumesMarcados.delete(n) : volumesMarcados.add(n);
    return abrirColecao(s.chave, true);
  }
  const aplicar = e.target.closest("[data-aplicar]");
  if (aplicar) return aplicarMarcados(s, aplicar.dataset.aplicar);

  const vol = e.target.closest("[data-vol-abrir]");
  if (vol) return abrirFicha(vol.dataset.volAbrir);                 // a ficha abre por cima

  const novo = e.target.closest("[data-novo-vol]");
  if (novo) {
    const v = Number(novo.dataset.novoVol);
    escolhendoVolume = null;
    if (novo.dataset.novoVol === "cancelar") return abrirColecao(s.chave, true);
    abrirColecao(s.chave, true);
    return abrirFormulario(null, { ...presetVolume(s, v), status: novo.dataset.novoStatus });
  }
  const add = e.target.closest("[data-add-vol]");
  if (add) { escolhendoVolume = Number(add.dataset.addVol); return abrirColecao(s.chave, true); }

  const filtro = e.target.closest("[data-filtrar-campo]");
  if (filtro) { $("colecao").close(); return filtrarPor(filtro.dataset.filtrarCampo, filtro.dataset.filtrarValor); }

  const acao = e.target.closest("[data-col-acao]")?.dataset.colAcao;
  if (acao === "fechar") $("colecao").close();
  if (acao === "proximo") {
    const semItem = s.faltam.filter(v => !s.itens.some(i => i.volume === v));
    abrirFormulario(null, presetVolume(s, semItem[0] || s.total + 1));
  }
  if (acao === "grade") { $("colecao").close(); abrirSerie(s.chave); }
  if (acao === "sinopse") e.target.closest(".sinopse").classList.toggle("aberta");
  if (acao === "marcar") {
    marcandoVolumes = !marcandoVolumes;
    volumesMarcados.clear();
    return abrirColecao(s.chave, true);
  }
  if (acao === "marcarNenhum") { volumesMarcados.clear(); return abrirColecao(s.chave, true); }
  if (acao === "marcarFaixa") {
    const de = Math.max(1, Number($("marcarDe").value) || 1);
    const ate = Math.max(de, Number($("marcarAte").value) || de);
    if (ate - de > 500) return avisar("Escolha uma faixa menor (até 500 volumes).");
    for (let v = de; v <= ate; v++) volumesMarcados.add(v);
    return abrirColecao(s.chave, true);
  }
  if (acao === "total") {
    modoColecao = modoColecao === "total" ? "" : "total";
    abrirColecao(s.chave, true);
    $("colTotal")?.select();
  }
  if (acao === "renomear" || acao === "juntar") {
    modoColecao = modoColecao === acao ? "" : acao;     // clicar de novo fecha
    abrirColecao(s.chave, true);
    $("colNovoNome")?.select();
  }
  if (acao === "cancelarEdicao") { modoColecao = ""; abrirColecao(s.chave, true); }
  if (acao === "lancamento") { modoColecao = modoColecao === "lancamento" ? "" : "lancamento"; abrirColecao(s.chave, true); }
  if (acao === "salvarLancamento") {
    const data = $("lancData").value;
    if (!data) return avisar("Escolha a data do lançamento.");
    modoColecao = "";
    await gravarLancamento(s, { data, volume: Number($("lancVol").value) || null });
  }
  if (acao === "tirarLancamento") { modoColecao = ""; await gravarLancamento(s, null); }
  if (acao === "capas") await procurarCapasColecao(s);
  if (acao === "editarMarcados") {
    const ids = s.itens.filter(i => volumesMarcados.has(i.volume)).map(i => i.id);
    if (!ids.length) return avisar("Marque volumes que já estão cadastrados (os com + ainda não existem).");
    selecionados.clear();
    ids.forEach(id => selecionados.add(id));
    editandoColecao = s.chave;
    abrirLote();
  }
  if (acao === "salvarNome") {
    const novo = $("colNovoNome").value.trim();
    if (!novo || novo === s.nome) { modoColecao = ""; return abrirColecao(s.chave, true); }
    await renomearColecao(s, novo);
  }
  if (acao === "confirmarJuntar") {
    const destino = calcularSeries().find(x => x.chave === $("colJuntarCom").value);
    if (destino) await juntarColecoes(s, destino);
  }
});

// mudou o total de volumes: grava em todos os volumes da coleção
$("colecao").addEventListener("change", async (e) => {
  if (e.target.id !== "colTotal") return;
  if (!e.target.value) return;
  const total = Number(e.target.value) || null;
  const s = calcularSeries().find(x => x.chave === colecaoAtual);
  for (const i of s.itens) await bd.salvar({ ...i, totalSerie: total });
  await recarregar();
  avisar(total ? `Coleção com ${total} volumes.` : "Total removido.");
});

/* -----------------------------------------------------------------
   PARTE Q — FALTANTES: a "lista de compras"
   Para cada coleção com volumes faltando, mostra os números que faltam
   (clique para adicionar) e, no fim, os itens da lista de desejos.
------------------------------------------------------------------ */
function textoFaltantes() {
  const linhas = calcularSeries().filter(s => s.faltam.length)
    .map(s => `${s.nome}: ${faixas(s.faltam)}`);
  const desejos = itens.filter(i => i.status === "desejo" && !i.serie).map(i => `${i.titulo}${i.autor ? " — " + i.autor : ""}`);
  return [...linhas, ...(desejos.length ? ["", "Lista de desejos:", ...desejos] : [])].join("\n");
}

function desenharFaltantes() {
  const series = calcularSeries().filter(s => s.faltam.length && (!filtroTipo || s.tipo === filtroTipo));
  const desejos = itens.filter(i => i.status === "desejo" && !i.serie && (!filtroTipo || i.tipo === filtroTipo));
  const totalFaltam = series.reduce((soma, s) => soma + s.faltam.length, 0);

  if (!series.length && !desejos.length) {
    $("grade").innerHTML = `<div class="vazio"><strong>Nada faltando!</strong>
      Todas as coleções estão completas e a lista de desejos está vazia.
      <br>Dica: informe o <b>Total de volumes</b> no painel de cada coleção.</div>`;
    return;
  }
  $("grade").innerHTML = `
    <div class="faltantes">
      <div class="faltantes-topo">
        <h2>${totalFaltam} volumes faltando em ${series.length} ${series.length === 1 ? "coleção" : "coleções"}</h2>
        <button type="button" class="btn" id="copiarFaltantes">📋 Copiar lista</button>
      </div>
      ${series.map(s => `
        <div class="falta-linha">
          <div class="vol-capa t-${s.tipo} ${s.capaSemTer ? "sem-ter" : ""}" data-colecao="${escapar(s.chave)}" title="Abrir a coleção">
            ${escapar(s.nome.slice(0, 18))}${s.capa ? `<img src="${escapar(s.capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
          <div>
            <h3>${escapar(s.nome)}</h3>
            <div class="dica" style="margin:0">${s.tenho.length} de ${s.total} · faltam ${faixas(s.faltam)}</div>
            <div class="falta-chips">${s.faltam.map(v => {
              const desejo = s.itens.find(i => i.volume === v);
              return desejo
                ? `<button type="button" class="des" data-abrir-item="${desejo.id}" title="Na lista de desejos — abrir">⭐ ${v}</button>`
                : `<button type="button" data-falta-col="${escapar(s.chave)}" data-falta-vol="${v}" title="Adicionar o volume ${v}">+ ${v}</button>`;
            }).join("")}</div>
          </div>
        </div>`).join("")}
      ${desejos.length ? `<h3>⭐ Lista de desejos</h3>
        <div class="grade">${desejos.map(cardItem).join("")}</div>` : ""}
    </div>`;
}

$("grade").addEventListener("click", async (e) => {
  if (visao !== "faltantes") return;
  if (e.target.id === "copiarFaltantes") {
    try { await navigator.clipboard.writeText(textoFaltantes()); avisar("Lista copiada! Cole onde quiser."); }
    catch { avisar("Não consegui copiar. Tente de novo."); }
  }
  const falta = e.target.closest("[data-falta-col]");
  if (falta) {
    const s = calcularSeries().find(x => x.chave === falta.dataset.faltaCol);
    abrirFormulario(null, presetVolume(s, Number(falta.dataset.faltaVol)));
  }
  const abrir = e.target.closest("[data-abrir-item]");
  if (abrir) abrirFicha(abrir.dataset.abrirItem);
});

// ao fechar o painel, desliga o modo "Marcar vários"
$("colecao").addEventListener("close", () => {
  marcandoVolumes = false;
  volumesMarcados.clear();
  modoColecao = "";
  escolhendoVolume = null;
});

// Depois de editar vários pela coleção, volta para o painel atualizado
let editandoColecao = "";
$("lote").addEventListener("close", () => {
  if (!editandoColecao) return;
  const chave = editandoColecao;
  editandoColecao = "";
  if (!selecionando) selecionados.clear();
  marcandoVolumes = false;
  volumesMarcados.clear();
  colecaoParaAtualizar = chave;
  if ($("colecao").open) abrirColecao(chave, true);
});
// quando a edição em lote termina de salvar, redesenha o painel com os dados novos
let colecaoParaAtualizar = "";
document.addEventListener("itens-salvos", () => {
  if (colecaoParaAtualizar && $("colecao").open) abrirColecao(colecaoParaAtualizar, true);
  colecaoParaAtualizar = "";
});
