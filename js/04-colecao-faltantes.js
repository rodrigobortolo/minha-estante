/* -----------------------------------------------------------------
   PARTE O — PAINEL DA COLEÇÃO
   Mostra a obra (capa do volume 1, autores, editora, sinopse) e uma
   grade com TODOS os volumes: os que você tem, os da lista de desejos
   e os que faltam (com botão para adicionar já preenchido).
------------------------------------------------------------------ */
function cardVolume(i) {
  const principal = i.titulo.split(": ")[0];
  return `
    <button type="button" class="vol-card" data-vol-abrir="${i.id}" title="${escapar(i.titulo)}">
      <div class="vol-capa t-${i.tipo}">${escapar(i.volume ? "Vol. " + i.volume : principal)}
        ${i.capa ? `<img src="${escapar(i.capa)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
      ${faixaStatus(i)}
      <b>${i.volume ? "Volume " + i.volume : escapar(principal)}</b>
      <span class="vol-status">${STATUS[i.status] || ""}${i.favorito ? " · ♥" : ""}</span>
    </button>`;
}

function abrirColecao(chave, manterRolagem = false) {
  if (chave !== colecaoAtual && !manterRolagem) modoColecao = "";
  const s = calcularSeries().find(x => x.chave === chave);
  if (!s) { if ($("colecao").open) $("colecao").close(); return; }
  colecaoAtual = chave;

  const unicos = (lista) => [...new Set(lista.map(x => (x || "").trim()).filter(Boolean))];
  const autores = unicos(s.itens.flatMap(i => (i.autor || "").split(",")));
  const editoras = unicos(s.itens.map(i => i.editora));
  const tags = unicos(s.itens.flatMap(i => i.tags || []));
  const generos = unicos(s.itens.flatMap(i => i.generos || []));
  const notas = s.itens.map(i => i.nota).filter(Boolean);
  const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 0;
  const lidos = s.itens.filter(i => i.status === "lido").length;
  const primeiro = s.itens.find(i => i.volume === 1) || s.itens[0];
  const sinopse = primeiro.obs || (s.itens.find(i => i.obs) || {}).obs || "";
  const pct = s.total ? Math.round(s.tenho.length / s.total * 100) : 100;
  // próximo volume = o primeiro número que ainda não tem nenhum item (nem na lista de desejos)
  const semItem = s.faltam.filter(v => !s.itens.some(i => i.volume === v));
  const proximo = semItem[0] || s.total + 1;
  const link = (campo, v) => `<button type="button" class="link-filtro" data-filtrar-campo="${campo}" data-filtrar-valor="${escapar(v)}">${escapar(v)}</button>`;

  // um card para cada número de 1 até o total; os que faltam ficam tracejados
  const blocos = [];
  for (let v = 1; v <= s.total; v++) {
    const doVolume = s.itens.filter(i => i.volume === v);
    if (doVolume.length) { doVolume.forEach(i => blocos.push(cardVolume(i))); continue; }
    blocos.push(`
      <div class="vol-card falta">
        <div class="vol-capa">Vol. ${v}</div>
        <b>Volume ${v}</b>
        <button type="button" class="btn" data-add-vol="${v}">+ Adicionar</button>
      </div>`);
  }
  s.itens.filter(i => !(i.volume > 0)).forEach(i => blocos.push(cardVolume(i)));   // sem número

  $("colecaoConteudo").innerHTML = `
    <div class="col-topo">
      ${s.capa ? `<div class="col-fundo" style="background-image:url('${escapar(s.capa)}')"></div>` : ""}
      <div class="col-topo-conteudo">
        <div class="ficha-capa t-${s.tipo}">${escapar(s.nome)}
          ${s.capa ? `<img src="${escapar(s.capa)}" alt="Capa de ${escapar(s.nome)}" onerror="this.remove()">` : ""}</div>
        <div>
          <h2 id="colTitulo">${escapar(s.nome)}</h2>
          ${autores.length ? `<p style="margin:6px 0">Obra de: ${autores.map(a => link("autor", a)).join(", ")}</p>` : ""}
          <div class="selos">
            <span class="selo">${TIPOS[s.tipo]}</span>
            ${editoras.map(e => `<span class="selo">${link("editora", e)}</span>`).join("")}
            ${media ? `<span class="selo estrelas">★ ${media.toFixed(1).replace(".", ",")}</span>` : ""}
            ${generos.map(g => `<span class="selo">${link("genero", g)}</span>`).join("")}
            ${tags.map(t => `<span class="selo">${escapar(t)}</span>`).join("")}
          </div>
          <div class="barra grande"><i style="width:${pct}%"></i></div>
          <p class="dica"><b>${s.tenho.length} de ${s.total || "?"} volumes</b> adquiridos (${pct}%) · ${lidos} lidos
            ${s.faltam.length ? ` · faltam: ${faixas(s.faltam)}` : " · ✔ coleção completa"}
            ${s.desejo.length ? ` · ⭐ desejo: ${faixas(s.desejo)}` : ""}</p>
        </div>
      </div>
    </div>
    <div class="col-corpo">
      ${sinopse ? `<p class="sinopse">${escapar(sinopse)}</p>` : ""}
      <div class="col-controles">
        <label>Total de volumes da coleção:
          <input id="colTotal" type="number" min="1" value="${s.total || ""}" aria-label="Total de volumes"></label>
        <button type="button" class="btn principal" data-col-acao="proximo">+ Adicionar volume ${proximo}</button>
        <button type="button" class="btn" data-col-acao="grade">Ver na grade</button>
        <button type="button" class="btn" data-col-acao="renomear">✏️ Renomear</button>
        <button type="button" class="btn" data-col-acao="juntar">🔗 Juntar com…</button>
      </div>
      ${blocoEdicaoColecao(s)}
      <h3>Volumes</h3>
      <div class="vol-grade">${blocos.join("")}</div>
    </div>
    <div class="ficha-rodape">
      <span class="dica" style="margin-right:auto">Clique num volume para abrir a ficha.</span>
      <button type="button" class="btn" data-col-acao="fechar">Fechar</button>
    </div>`;

  const painel = $("colecao");
  const rolagem = painel.scrollTop;
  if (!painel.open) painel.showModal();
  painel.scrollTop = manterRolagem ? rolagem : 0;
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
  return (nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .split(/[^a-z0-9]+/).filter(p => p && !PALAVRAS_IGNORAR.has(p)).join("");
}
function parecidas(a, b) {
  const x = nomeBase(a.nome), y = nomeBase(b.nome);
  return x && y && (x === y || (Math.min(x.length, y.length) >= 5 && (x.startsWith(y) || y.startsWith(x))));
}

function blocoEdicaoColecao(s) {
  if (modoColecao === "renomear") return `
    <div class="col-controles col-edicao">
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
      <div class="col-controles col-edicao">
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
    autor: base.autor || "", editora: base.editora || "", status: "tenho",
  };
}

$("colecao").addEventListener("click", async (e) => {
  if (e.target === $("colecao")) return $("colecao").close();     // clicou fora
  const s = calcularSeries().find(x => x.chave === colecaoAtual);
  if (!s) return;

  const vol = e.target.closest("[data-vol-abrir]");
  if (vol) return abrirFicha(vol.dataset.volAbrir);                 // a ficha abre por cima

  const add = e.target.closest("[data-add-vol]");
  if (add) return abrirFormulario(null, presetVolume(s, Number(add.dataset.addVol)));

  const filtro = e.target.closest("[data-filtrar-campo]");
  if (filtro) { $("colecao").close(); return filtrarPor(filtro.dataset.filtrarCampo, filtro.dataset.filtrarValor); }

  const acao = e.target.closest("[data-col-acao]")?.dataset.colAcao;
  if (acao === "fechar") $("colecao").close();
  if (acao === "proximo") {
    const semItem = s.faltam.filter(v => !s.itens.some(i => i.volume === v));
    abrirFormulario(null, presetVolume(s, semItem[0] || s.total + 1));
  }
  if (acao === "grade") { $("colecao").close(); abrirSerie(s.chave); }
  if (acao === "renomear" || acao === "juntar") {
    modoColecao = modoColecao === acao ? "" : acao;     // clicar de novo fecha
    abrirColecao(s.chave, true);
    $("colNovoNome")?.select();
  }
  if (acao === "cancelarEdicao") { modoColecao = ""; abrirColecao(s.chave, true); }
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
          <div class="vol-capa t-${s.tipo}" data-colecao="${escapar(s.chave)}" title="Abrir a coleção">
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
