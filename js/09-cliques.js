/* -----------------------------------------------------------------
   PARTE E — CLIQUES NA GRADE E NOS CONTADORES
   Em vez de um "ouvinte" por botão, colocamos UM no pai e vemos
   qual botão foi clicado (isso se chama "delegação de eventos").
------------------------------------------------------------------ */
$("grade").addEventListener("click", async (e) => {
  const idEditar = e.target.dataset.editar;
  const idApagar = e.target.dataset.apagar;

  if (idEditar) return abrirFormulario(itens.find(i => i.id === idEditar));
  if (idApagar) return excluirItem(idApagar);

  // coração: liga/desliga favorito sem abrir a ficha
  const fav = e.target.closest("[data-fav]");
  if (fav) {
    const item = itens.find(i => i.id === fav.dataset.fav);
    await bd.salvar({ ...item, favorito: !item.favorito });
    return recarregar();
  }
  // cabeçalho da tabela: ordena (clicar de novo inverte)
  const col = e.target.closest("[data-col]");
  if (col) {
    colAsc = colOrdem === col.dataset.col ? !colAsc : true;
    colOrdem = col.dataset.col;
    return desenhar();
  }
  // estatísticas: clicou num autor, editora, mês…
  const filtro = e.target.closest("[data-filtrar-campo]");
  if (filtro) return filtrarPor(filtro.dataset.filtrarCampo, filtro.dataset.filtrarValor);

  // modo seleção: clicar no card/linha marca ou desmarca
  if (selecionando) {
    const alvo = e.target.closest("[data-abrir]");
    if (!alvo) return;
    const id = alvo.dataset.abrir;
    selecionados.has(id) ? selecionados.delete(id) : selecionados.add(id);
    return desenhar();
  }
  // tag dentro da tabela
  const tag = e.target.closest("[data-tag]");
  if (tag) return filtrarTag(tag.dataset.tag);

  // clicou em qualquer outro lugar do card → abre a ficha ou a série
  const card = e.target.closest("[data-abrir], [data-serie], [data-colecao]");
  if (!card) return;
  if (card.dataset.abrir) abrirFicha(card.dataset.abrir);
  else abrirColecao(card.dataset.colecao || card.dataset.serie);
});

// Acessibilidade: Enter no card (navegando pelo teclado com Tab) também abre
$("grade").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches(".card, tr[data-abrir]")) e.target.click();
});

// Abas Itens / Séries
document.querySelector(".abas").addEventListener("click", (e) => {
  const aba = e.target.closest(".aba");
  if (!aba) return;
  visao = aba.dataset.visao;
  if (visao !== "itens" && visao !== "tabela") filtroSerie = "";
  desenhar();
});

// ✕ do chip da série
$("chipSerie").addEventListener("click", (e) => {
  if (e.target.id === "fecharSerie") { filtroSerie = ""; desenhar(); }
  if (e.target.id === "fecharExtra") { filtroExtra = null; desenhar(); }
});

$("contadores").addEventListener("click", (e) => {
  const botao = e.target.closest(".contador");
  if (!botao) return;
  filtroTipo = botao.dataset.tipo;
  desenhar();
});

// Busca e filtros redesenham na hora
$("busca").addEventListener("input", desenhar);
$("filtroStatus").addEventListener("change", desenhar);
$("filtroTag").addEventListener("change", desenhar);
$("filtroGenero").addEventListener("change", desenhar);
$("filtroEditora").addEventListener("change", desenhar);

function filtrarTag(tag) {
  $("filtroTag").value = tag;
  desenhar();                                    // recria as opções…
  $("filtroTag").value = tag;                    // …e garante a escolhida
  if (!["itens", "tabela"].includes(visao)) { visao = "itens"; desenhar(); }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$("ordem").addEventListener("change", desenhar);
