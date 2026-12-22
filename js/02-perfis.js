/* -----------------------------------------------------------------
   PARTE B2 — PERFIS: cada perfil é uma estante separada
   Todos os itens ficam na mesma tabela; cada um guarda em "perfil" de
   qual estante é. Sem esse campo = perfil principal (tudo que já existia
   antes da versão 1.36). O nome de cada perfil também é uma linha da
   tabela, com o id começando por "perfil~". Assim nada muda no Supabase.
------------------------------------------------------------------ */
const PERFIL_PRINCIPAL = "principal";
const PREFIXO_PERFIL = "perfil~";
let perfis = [{ id: PERFIL_PRINCIPAL, nome: "Principal", itens: 0 }];
let perfilAtual = lerPref("perfil-atual") || PERFIL_PRINCIPAL;
let perfilDoItem = new Map();      // id do item → perfil (de todos os perfis)

const ehPerfil = (i) => String(i.id).startsWith(PREFIXO_PERFIL);
const nomeDoPerfil = (id = perfilAtual) => perfis.find(p => p.id === id)?.nome || "Principal";

/* Embrulha um banco (do aparelho ou da nuvem) para mostrar só o perfil aberto.
   Continua com as mesmas funções; "bruto" é o banco de verdade, com tudo. */
function comPerfil(banco) {
  return {
    nome: banco.nome,
    bruto: banco,
    async listar() {
      const tudo = await banco.listar();
      const guardados = tudo.filter(ehPerfil).map(i => ({ id: i.id.slice(PREFIXO_PERFIL.length), nome: i.titulo }));
      const lista = tudo.filter(i => !ehPerfil(i));
      perfilDoItem = new Map(lista.map(i => [i.id, i.perfil || PERFIL_PRINCIPAL]));
      const contagem = {};
      for (const p of perfilDoItem.values()) contagem[p] = (contagem[p] || 0) + 1;
      if (!guardados.some(p => p.id === PERFIL_PRINCIPAL)) guardados.push({ id: PERFIL_PRINCIPAL, nome: "Principal" });
      perfis = guardados.map(p => ({ ...p, itens: contagem[p.id] || 0 }))
        .sort((a, b) => (b.id === PERFIL_PRINCIPAL) - (a.id === PERFIL_PRINCIPAL) || a.nome.localeCompare(b.nome, "pt-BR"));
      // o perfil aberto foi apagado em outro aparelho? volta para o principal
      if (!perfis.some(p => p.id === perfilAtual)) { perfilAtual = PERFIL_PRINCIPAL; gravarPref("perfil-atual", perfilAtual); }
      mostrarPerfil();
      return lista.filter(i => (i.perfil || PERFIL_PRINCIPAL) === perfilAtual).map(i => ({ ...i, perfil: perfilAtual }));
    },
    salvar: (item) => banco.salvar({ ...item, perfil: item.perfil || perfilAtual }),
    apagar: (id) => banco.apagar(id),
  };
}

function mostrarPerfil() {
  $("perfilNome").textContent = nomeDoPerfil();
  if ($("perfis").open) desenharPerfis();
}

async function abrirPerfil(id) {
  $("perfis").close();
  if (id === perfilAtual) return;
  perfilAtual = id;
  gravarPref("perfil-atual", id);
  // começa limpo: sem filtros, seleção, coleção aberta ou "Desfazer" do outro perfil
  $("aviso").classList.remove("mostrar");
  if (selecionando) $("btnSelecionar").click();
  $("limparFiltros").click();
  filtroSerie = ""; filtroTipo = ""; colecaoAtual = null; visao = "inicio";
  itens = (await comPerfil(bdLocal || bd.bruto).listar()).map(sanear);   // a cópia do aparelho aparece na hora
  desenhar();
  scrollTo(0, 0);
  avisar(`Perfil ${nomeDoPerfil()}`);
  if (usuario) recarregar();
}

/* ---- Janela dos perfis ---- */
let editandoPerfil = "";      // "", "novo" ou o id do perfil sendo renomeado ou apagado
let apagandoPerfil = false;

function desenharPerfis(erro = "") {
  const p = perfis.find(x => x.id === editandoPerfil);
  let corpo;
  if (apagandoPerfil && p) {
    corpo = `<p>Apagar o perfil <b>${escapar(p.nome)}</b> e ${p.itens === 1 ? "o item dele" : `os ${p.itens} itens dele`}? Não dá para desfazer.</p>
      ${p.itens ? '<p class="dica">Antes de apagar, baixamos um backup (.json) com os itens.</p>' : ""}
      <div class="conta-botoes"><button type="button" class="btn perigo" data-perfil="confirmar">Apagar perfil</button>
        <button type="button" class="btn" data-perfil="voltar">Cancelar</button></div>`;
  } else if (editandoPerfil) {
    corpo = `<form id="formPerfil" class="conta-corpo" style="padding:0"><label>Nome do perfil
        <input name="nome" maxlength="30" required placeholder="Ex.: Livros da Ana" value="${escapar(p?.nome || "")}"></label>
      <div class="conta-botoes"><button type="submit" class="btn principal">${p ? "Salvar nome" : "Criar perfil"}</button>
        <button type="button" class="btn" data-perfil="voltar">Cancelar</button></div></form>`;
  } else {
    corpo = `<ul class="perfis-lista">${perfis.map(x => `<li>
        <button type="button" class="perfil-abrir" data-perfil="abrir" data-id="${escapar(x.id)}" aria-current="${x.id === perfilAtual}">
          <b>${escapar(x.nome)}</b><small>${x.itens} ${x.itens === 1 ? "item" : "itens"}${x.id === perfilAtual ? " · aberto" : ""}</small></button>
        <button type="button" class="btn-icone" data-perfil="renomear" data-id="${escapar(x.id)}" aria-label="Renomear ${escapar(x.nome)}" title="Renomear">✏️</button>
        ${x.id !== PERFIL_PRINCIPAL && x.id !== perfilAtual ? `<button type="button" class="btn-icone" data-perfil="apagar" data-id="${escapar(x.id)}" aria-label="Apagar ${escapar(x.nome)}" title="Apagar">🗑</button>` : ""}
      </li>`).join("")}</ul>
      <p class="dica">Cada perfil é uma estante separada. Para apagar um, abra outro antes. O principal não pode ser apagado.</p>
      <div class="conta-botoes"><button type="button" class="btn principal" data-perfil="novo">+ Novo perfil</button>
        <button type="button" class="btn" data-perfil="fechar">Fechar</button></div>`;
  }
  $("perfisConteudo").innerHTML = `${erro ? `<p class="conta-msg" role="alert">${escapar(erro)}</p>` : ""}${corpo}`;
  $("formPerfil")?.elements.nome.focus();
}

$("perfilBotao").addEventListener("click", () => {
  editandoPerfil = ""; apagandoPerfil = false;
  desenharPerfis();
  $("perfis").showModal();
});

$("perfis").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nome = e.target.elements.nome.value.trim();
  if (!nome) return;
  if (perfis.some(p => p.id !== editandoPerfil && p.nome.toLowerCase() === nome.toLowerCase())) return desenharPerfis("Já existe um perfil com esse nome.");
  const novo = editandoPerfil === "novo";
  const id = novo ? novoId() : editandoPerfil;
  await bd.bruto.salvar({ id: PREFIXO_PERFIL + id, titulo: nome });
  perfis = novo ? [...perfis, { id, nome, itens: 0 }] : perfis.map(p => p.id === id ? { ...p, nome } : p);
  editandoPerfil = "";
  if (novo) return abrirPerfil(id);
  mostrarPerfil();
});

$("perfis").addEventListener("click", async (e) => {
  if (e.target === $("perfis")) return $("perfis").close();
  const b = e.target.closest("[data-perfil]");
  if (!b) return;
  const acao = b.dataset.perfil;
  if (acao === "fechar") return $("perfis").close();
  if (acao === "abrir") return abrirPerfil(b.dataset.id);
  if (acao === "confirmar") {
    b.disabled = true;
    const id = editandoPerfil, nome = nomeDoPerfil(id);
    const dele = (await bd.bruto.listar()).filter(i => !ehPerfil(i) && i.perfil === id);
    if (dele.length) baixar(JSON.stringify({ versao: 1, exportadoEm: new Date().toISOString(), itens: dele }, null, 2),
      `minha-estante-${normalizar(nome) || "perfil"}-${hojeISO()}.json`, "application/json");
    for (const i of dele) await bd.bruto.apagar(i.id);
    await bd.bruto.apagar(PREFIXO_PERFIL + id);
    perfis = perfis.filter(p => p.id !== id);
    avisar(`Perfil ${nome} apagado.`);
  }
  editandoPerfil = acao === "novo" ? "novo" : ["renomear", "apagar"].includes(acao) ? b.dataset.id : "";
  apagandoPerfil = acao === "apagar";
  desenharPerfis();
});
