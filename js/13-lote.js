/* -----------------------------------------------------------------
   PARTE M — AÇÕES EM LOTE (seleção, edição, completar dados, excluir)
   Toda ação em lote guarda cópias dos itens antes de mudar,
   para o botão "Desfazer" conseguir voltar tudo.
------------------------------------------------------------------ */
function alternarSelecao() {
  fecharMenu();
  selecionando = !selecionando;
  if (!selecionando) selecionados.clear();
  desenhar();
}
$("btnSelecionar").addEventListener("click", alternarSelecao);
$("btnSelecionarBarra").addEventListener("click", alternarSelecao);   // botão na barra da Estante

// Salva uma lista de itens e oferece "Desfazer" (que regrava as cópias antigas)
async function salvarLote(novos, antigos, mensagem) {
  for (const item of novos) await bd.salvar(item);
  await recarregar();
  document.dispatchEvent(new Event("itens-salvos"));
  avisar(mensagem, {
    texto: "Desfazer",
    acao: async () => {
      for (const item of antigos) await bd.salvar(item);
      await recarregar();
      avisar("Alterações desfeitas.");
    },
  });
}

function itensSelecionados() {
  return itens.filter(i => selecionados.has(i.id));
}

$("barraLote").addEventListener("click", async (e) => {
  const acao = e.target.closest("[data-lote]")?.dataset.lote;
  if (!acao) return;
  const lista = itensSelecionados();

  if (acao === "todos") { itensVisiveis().forEach(i => selecionados.add(i.id)); return desenhar(); }
  if (acao === "nenhum") { selecionados.clear(); return desenhar(); }
  if (acao === "sair") { selecionando = false; selecionados.clear(); return desenhar(); }
  if (lista.length === 0) return avisar("Selecione pelo menos um item.");

  if (acao === "editar") abrirLote();
  if (acao === "completar") completarDados(lista, e.target.closest("button"));
  if (acao === "excluir") {
    const copias = lista.map(i => ({ ...i }));
    for (const i of lista) await bd.apagar(i.id);
    selecionados.clear();
    await recarregar();
    avisar(`${copias.length} itens excluídos.`, {
      texto: "Desfazer",
      acao: async () => {
        for (const i of copias) await bd.salvar(i);
        await recarregar();
        avisar("Itens restaurados!");
      },
    });
  }
});

/* ---- Edição em lote ---- */
const formLote = $("formLote");

function abrirLote() {
  formLote.reset();
  $("tituloLote").textContent = `Editar ${selecionados.size} ${selecionados.size === 1 ? "item" : "itens"}`;
  $("lote").showModal();
}
$("cancelarLote").addEventListener("click", () => $("lote").close());

// "a, B ,, c" → ["a", "B", "c"]
const listaTags = (texto) => texto.split(",").map(t => t.trim()).filter(Boolean);

formLote.addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = formLote.elements;
  const mais = listaTags(d.tagsMais.value);
  const menos = listaTags(d.tagsMenos.value).map(t => t.toLowerCase());
  const antigos = itensSelecionados().map(i => ({ ...i }));
  const quantos = antigos.length || 1;      // para "dividir o preço entre os selecionados"

  const novos = antigos.map(antigo => {
    const i = { ...antigo, origem: { ...(antigo.origem || {}) } };
    // muda um campo e registra que foi você (manual)
    const mudar = (campo, valor) => { i[campo] = valor; i.origem[campo] = "manual"; };

    if (d.tipo.value) mudar("tipo", d.tipo.value);
    if (d.status.value && d.status.value !== i.status) Object.assign(i, mudancasDeStatus(i, d.status.value));
    if (d.favorito.value) i.favorito = d.favorito.value === "sim";
    if (d.serie.value.trim()) mudar("serie", d.serie.value.trim());
    if (d.totalSerie.value) mudar("totalSerie", Number(d.totalSerie.value));
    if (d.editora.value.trim()) mudar("editora", d.editora.value.trim());
    if (d.autor.value.trim()) mudar("autor", d.autor.value.trim());
    if (d.ano.value) mudar("ano", Number(d.ano.value));
    if (d.detectar.checked) {
      const vol = separarVolume(i.titulo);
      if (vol) { mudar("serie", d.serie.value.trim() || vol.serie); mudar("volume", vol.volume); }
    }
    if (d.nota.value !== "") mudar("nota", Number(d.nota.value));
    if (d.preco.value) {
      const preco = Number(d.preco.value);
      mudar("preco", d.dividirPreco.checked ? Math.round(preco / quantos * 100) / 100 : preco);
    }
    if (d.ganhei.value) mudar("ganhei", d.ganhei.value === "sim");
    if (d.dataCompra.value) mudar("dataCompra", d.dataCompra.value);
    if (d.lojaCompra.value.trim()) mudar("lojaCompra", d.lojaCompra.value.trim());
    if (d.estado.value) mudar("estado", d.estado.value);
    const gMais = listaTags(d.generosMais.value), gMenos = listaTags(d.generosMenos.value).map(g => g.toLowerCase());
    if (gMais.length || gMenos.length) {
      const generos = (i.generos || []).filter(g => !gMenos.includes(g.toLowerCase()));
      for (const g of gMais) if (!generos.some(x => x.toLowerCase() === g.toLowerCase())) generos.push(g);
      mudar("generos", generos);
    }
    if (mais.length || menos.length) {
      const tags = (i.tags || []).filter(t => !menos.includes(t.toLowerCase()));
      for (const t of mais) if (!tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t);
      i.tags = tags;
    }
    return i;
  });

  $("lote").close();
  await salvarLote(novos, antigos, `${novos.length} itens atualizados.`);
});

/* ---- Completar dados online ----
   Para cada item com ISBN, busca os dados e preenche SÓ os campos vazios.
   Nada que você digitou é apagado. Vai um por um para não sobrecarregar as APIs. */
const CAMPOS_COMPLETAR = ["autor", "editora", "ano", "paginas", "capa", "generos"];

function faltaAlgo(i) {
  return CAMPOS_COMPLETAR.some(c => vazio(i[c]));
}

async function completarDados(lista, botao) {
  const alvos = lista.filter(i => i.isbn && faltaAlgo(i));
  const semIsbn = lista.filter(i => !i.isbn && faltaAlgo(i)).length;
  if (alvos.length === 0) {
    return avisar(semIsbn ? `Os itens incompletos não têm ISBN (${semIsbn}). Preencha o ISBN para completar.`
                          : "Todos os itens já estão completos!");
  }
  const textoOriginal = botao.textContent;
  botao.disabled = true;
  const antigos = [], novos = [];
  let campos = 0, feitos = 0;

  for (const item of alvos) {
    botao.textContent = `Buscando ${++feitos}/${alvos.length}…`;
    avisar(`🌐 Completando dados: ${feitos} de ${alvos.length}…`);
    let r;
    try { [r] = await buscarPorISBN(item.isbn); } catch { r = null; }
    if (!r) continue;
    const novo = { ...item, origem: { ...(item.origem || {}) } };
    for (const c of CAMPOS_COMPLETAR) {
      if (vazio(novo[c]) && !vazio(r[c])) {
        novo[c] = r[c];
        novo.origem[c] = "online";
        novo.fontesCampo = { ...(novo.fontesCampo || {}), [c]: (r.fontes && r.fontes[c]) || r.fonte };
        campos++;
      }
    }
    if (novo.origem && Object.values(novo.origem).includes("online") && !novo.fonteDados) novo.fonteDados = r.fonte;
    if (JSON.stringify(novo) !== JSON.stringify(item)) { antigos.push({ ...item }); novos.push(novo); }
  }

  botao.textContent = textoOriginal;
  botao.disabled = false;
  const extra = semIsbn ? ` ${semIsbn} sem ISBN ficaram de fora.` : "";
  if (novos.length === 0) return avisar(`Não encontrei dados novos para ${alvos.length} itens.${extra}`);
  await salvarLote(novos, antigos, `Completei ${novos.length === 1 ? "1 item" : novos.length + " itens"} (${campos} campos).${extra}`);
}

$("btnCompletar").addEventListener("click", (e) => {
  fecharMenu();
  const lista = selecionando && selecionados.size ? itensSelecionados() : itens;
  completarDados(lista, e.currentTarget);
});
