/* -----------------------------------------------------------------
   PARTE U — ANILIST (dados de mangás)
   No painel da coleção: ⋯ → "🎌 Dados do AniList".
   O AniList (anilist.co) é uma base grande e gratuita de mangás e animes.
   Ele traz: número de volumes (da edição JAPONESA), gêneros, sinopse
   (em inglês) e se a série já terminou. Não precisa de chave.
------------------------------------------------------------------ */
const ANILIST = "https://graphql.anilist.co";
const GENERO_ANILIST = {
  "Action": "Ação", "Adventure": "Aventura", "Comedy": "Comédia", "Drama": "Drama", "Ecchi": "Ecchi",
  "Fantasy": "Fantasia", "Horror": "Terror", "Mahou Shoujo": "Garota mágica", "Mecha": "Mecha", "Music": "Música",
  "Mystery": "Mistério", "Psychological": "Psicológico", "Romance": "Romance", "Sci-Fi": "Ficção científica",
  "Slice of Life": "Cotidiano", "Sports": "Esportes", "Supernatural": "Sobrenatural", "Thriller": "Suspense",
};
const SITUACAO_ANILIST = {
  FINISHED: "Finalizada", RELEASING: "Em publicação", HIATUS: "Em hiato", CANCELLED: "Cancelada", NOT_YET_RELEASED: "Ainda não lançada",
};
// Edições brasileiras que juntam ou mudam a numeração (o total do Japão não vale para elas)
const EDICAO_DIFERENTE = /\b(\d+\s*em\s*1|deluxe|kanzenban|gold|omnibus|black edition|remix|final edition|full color|big|perfect|edi[çc][ãa]o (definitiva|de luxo|especial))\b/i;

let anilist = { chave: "", termo: "", resultados: null, escolhido: -1, erro: "" };

// Tira do nome o que atrapalha a busca ("One Piece 3 em 1" → "One Piece")
function termoAnilist(nome) {
  return nome.replace(EDICAO_DIFERENTE, " ").replace(/\b(edi[çc][ãa]o|vol(ume)?s?|nova s[ée]rie)\b/gi, " ")
    .replace(/[-–:]\s*$/, "").replace(/\s+/g, " ").trim();
}

async function buscarAnilist(termo) {
  const consulta = `query ($busca: String) {
    Page(perPage: 6) {
      media(search: $busca, type: MANGA, sort: SEARCH_MATCH) {
        id title { romaji english native } volumes chapters status format countryOfOrigin
        startDate { year } genres description(asHtml: false) coverImage { medium }
        staff(perPage: 3, sort: RELEVANCE) { nodes { name { full } } }
      }
    }
  }`;
  const resposta = await fetch(ANILIST, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: consulta, variables: { busca: termo } }),
  });
  if (!resposta.ok) throw new Error("AniList: HTTP " + resposta.status);
  const dados = await resposta.json();
  return (dados.data?.Page?.media || []);
}

// Limpa a sinopse do AniList (tira <br>, <i>, "(Source: ...)")
function limparSinopse(texto) {
  return String(texto || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/\(Source:[^)]*\)/gi, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 1500);
}

function blocoAnilist(s) {
  if (anilist.chave !== s.chave) {
    anilist = { chave: s.chave, termo: termoAnilist(s.nome), resultados: null, escolhido: -1, erro: "" };
  }
  if (anilist.resultados === null && !anilist.erro) {
    const chave = s.chave;
    buscarAnilist(anilist.termo)
      .then(lista => { if (anilist.chave === chave) { anilist.resultados = lista; anilist.escolhido = lista.length ? 0 : -1; } })
      .catch(() => { if (anilist.chave === chave) anilist.erro = "Não consegui falar com o AniList agora. Verifique a internet."; })
      .finally(() => { if ($("colecao").open && colecaoAtual === chave && modoColecao === "anilist") abrirColecao(chave, true); });
  }
  const busca = `
    <div class="ani-busca">
      <input id="aniTermo" value="${escapar(anilist.termo)}" aria-label="Nome para buscar no AniList">
      <button type="button" class="btn" data-col-acao="aniBuscar">🔎 Buscar</button>
      <button type="button" class="btn" data-col-acao="cancelarEdicao">Cancelar</button>
    </div>`;
  if (anilist.erro) return `<div class="col-edicao ani">${busca}<p class="dica">${anilist.erro}</p></div>`;
  if (anilist.resultados === null) return `<div class="col-edicao ani">${busca}<p class="dica">🎌 Buscando "${escapar(anilist.termo)}" no AniList…</p></div>`;
  if (!anilist.resultados.length) return `<div class="col-edicao ani">${busca}<p class="dica">Não achei "${escapar(anilist.termo)}". Tente o nome em inglês ou japonês (ex.: "Shingeki no Kyojin").</p></div>`;

  const r = anilist.resultados[anilist.escolhido] || anilist.resultados[0];
  const nomeR = (m) => m.title.english || m.title.romaji || m.title.native;
  const generos = (r.genres || []).map(g => GENERO_ANILIST[g]).filter(Boolean);
  const totalInformado = s.itens.some(i => i.totalSerie) ? s.total : 0;
  const totalDiferente = Boolean(totalInformado && r.volumes && totalInformado !== r.volumes);
  const edicaoDiferente = EDICAO_DIFERENTE.test(s.nome) || totalDiferente;
  const marcarTotal = r.volumes && !edicaoDiferente && r.status === "FINISHED";
  const temSinopse = s.itens.some(i => i.obs || i.sinopseColecao);
  return `
    <div class="col-edicao ani">
      ${busca}
      <p class="dica">Qual destes é a sua coleção?</p>
      <div class="ani-lista">${anilist.resultados.map((m, k) => `
        <button type="button" class="ani-opcao ${k === anilist.escolhido ? "ativo" : ""}" data-col-acao="aniEscolher" data-k="${k}">
          ${m.coverImage?.medium ? `<img src="${escapar(m.coverImage.medium)}" alt="" loading="lazy">` : ""}
          <span><b>${escapar(nomeR(m))}</b>
            <small>${[m.title.romaji !== nomeR(m) && escapar(m.title.romaji), m.startDate?.year, SITUACAO_ANILIST[m.status],
              m.volumes ? m.volumes + " volumes" : "volumes ?"].filter(Boolean).join(" · ")}</small></span>
        </button>`).join("")}</div>
      <div class="ani-aplicar">
        <label class="marcar"><input type="checkbox" id="aniTotal" ${marcarTotal ? "checked" : ""} ${r.volumes ? "" : "disabled"}>
          Total de volumes: <b>${r.volumes || "?"}</b>
          <small>${totalDiferente ? `⚠️ sua coleção está com ${totalInformado}; ${r.volumes} é o total da edição japonesa — só marque se a sua edição seguir a japonesa`
            : edicaoDiferente ? "⚠️ é o total da edição japonesa; sua edição parece ter outra numeração" : "(edição japonesa)"}</small></label>
        <label class="marcar"><input type="checkbox" id="aniGeneros" ${generos.length ? "checked" : "disabled"}>
          Trocar os gêneros por: <b>${generos.join(", ") || "—"}</b></label>
        <label class="marcar"><input type="checkbox" id="aniSinopse" ${r.description && !temSinopse ? "checked" : ""} ${r.description ? "" : "disabled"}>
          Sinopse <small>(em inglês)</small></label>
        <label class="marcar"><input type="checkbox" id="aniSituacao" checked>
          Situação: <b>${SITUACAO_ANILIST[r.status] || r.status}</b></label>
        <button type="button" class="btn principal" data-col-acao="aniAplicar">Aplicar à coleção</button>
      </div>
    </div>`;
}

async function aplicarAnilist(s) {
  const r = anilist.resultados[anilist.escolhido];
  if (!r) return;
  const antigos = s.itens.map(i => ({ ...i }));
  const base = itemBase(s);
  const generos = ["Mangá", ...(r.genres || []).map(g => GENERO_ANILIST[g]).filter(Boolean)];
  const novos = s.itens.map(i => {
    const x = { ...i, origem: { ...(i.origem || {}) }, anilistId: r.id };
    if ($("aniTotal").checked && r.volumes) { x.totalSerie = r.volumes; x.origem.totalSerie = "online"; }
    if ($("aniGeneros").checked) { x.generos = generos; x.origem.generos = "online"; }
    if ($("aniSituacao").checked) { x.serieFinalizada = r.status === "FINISHED"; x.situacaoSerie = r.status; }
    if ($("aniSinopse").checked && i.id === base.id) x.sinopseColecao = limparSinopse(r.description);
    return x;
  });
  modoColecao = "";
  await salvarLote(novos, antigos, `🎌 ${s.nome}: dados do AniList aplicados.`);
}

// cliques do bloco do AniList (dentro do painel da coleção)
$("colecao").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-col-acao]");
  if (!b || !b.dataset.colAcao.startsWith("ani")) return;
  const s = calcularSeries().find(x => x.chave === colecaoAtual);
  if (!s) return;
  const acao = b.dataset.colAcao;
  if (acao === "anilist") {
    modoColecao = modoColecao === "anilist" ? "" : "anilist";
    if (modoColecao) anilist.chave = "";        // sempre busca de novo ao abrir
    return abrirColecao(s.chave, true);
  }
  if (acao === "aniBuscar") {
    anilist.termo = $("aniTermo").value.trim() || anilist.termo;
    anilist.resultados = null; anilist.erro = "";
    return abrirColecao(s.chave, true);
  }
  if (acao === "aniEscolher") { anilist.escolhido = Number(b.dataset.k); return abrirColecao(s.chave, true); }
  if (acao === "aniAplicar") return aplicarAnilist(s);
});
$("colecao").addEventListener("keydown", (e) => {
  if (e.target.id === "aniTermo" && e.key === "Enter") { e.preventDefault(); $("colecao").querySelector('[data-col-acao="aniBuscar"]').click(); }
});
