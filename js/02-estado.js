/* -----------------------------------------------------------------
   PARTE B — ESTADO DA TELA
------------------------------------------------------------------ */
let itens = [];            // cópia dos dados em memória
let filtroTipo = "";       // "" = todos
let editandoId = null;     // id do item em edição (null = novo)
let capaAtual = "";        // imagem da capa em texto (data URL)
// Versão do site: aumente a cada atualização (aparece no menu ⋯ e na página inicial)
const VERSAO_APP = "1.37";
const DATA_VERSAO = "22/12/2026";

// Campos de colecionador
const NOMES_ESTADO = { lacrado: "Lacrado", novo: "Novo", otimo: "Ótimo", bom: "Bom", regular: "Regular", danificado: "Danificado" };
const NOMES_ESPECIAL = { variante: "Capa variante", autografado: "Autografado", limitada: "Edição limitada", primeira: "1ª edição", brinde: "Com brinde/extras" };

let visao = "inicio";      // "inicio", "itens" (grade), "tabela", "series", "faltantes" ou "stats"
let colOrdem = "";         // coluna clicada na tabela ("" = usa o seletor "ordem")
let colAsc = true;         // crescente (true) ou decrescente (false)

// R$ 34,90 — Intl formata números e moedas no padrão do Brasil
const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const hojeISO = () => new Date().toLocaleDateString("sv-SE");   // "AAAA-MM-DD" no fuso local

// "a, b,, A " → ["a", "b"] (sem vazios e sem repetidos)
const listaUnica = (texto) => [...new Map((texto || "").split(",").map(t => t.trim()).filter(Boolean)
  .map(t => [t.toLowerCase(), t])).values()];

// Lista sem repetidos (ignorando maiúsculas e espaços), em ordem alfabética
function valoresUnicos(lista) {
  const mapa = new Map();
  for (const v of lista) { const t = (v || "").trim(); if (t && !mapa.has(t.toLowerCase())) mapa.set(t.toLowerCase(), t); }
  return [...mapa.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
// Recria as <option> de um <select> mantendo o valor escolhido
function preencherSelect(id, rotulo, valores) {
  const sel = $(id), escolhida = sel.value;
  sel.innerHTML = `<option value="">${rotulo}</option>` +
    valores.map(v => `<option ${v === escolhida ? "selected" : ""}>${escapar(v)}</option>`).join("");
  sel.classList.toggle("ativo", !!sel.value);
}

// Junta todas as tags usadas, sem repetir, em ordem alfabética
function todasAsTags() {
  return [...new Set(itens.flatMap(i => i.tags || []))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
let filtroSerie = "";      // chave da série aberta ("" = nenhuma)
let agrupar = true;        // agrupar coleções na grade (lido das preferências em iniciar)
let colecaoAtual = null;   // chave da coleção aberta no painel
let filtroExtra = null;    // { campo: "autor" | "editora" | "mes", valor: "..." }
let selecionando = false;  // modo "Selecionar" ligado?
const selecionados = new Set();   // ids marcados (Set = lista sem repetidos)

const TIPOS = { hq: "HQ", manga: "Mangá", revista: "Revista", livro: "Livro" };
const STATUS = { tenho: "📦 Tenho", lendo: "📖 Lendo", lido: "✅ Lido", desejo: "⭐ Desejo", naotenho: "🚫 Não tenho" };
// "Não tem" o exemplar: lista de desejos OU "não tenho" (cadastrado, mas não quer necessariamente).
// Esses ficam com a capa em preto e branco e contam como "falta" na coleção.
const naoTem = (i) => i.status === "desejo" || i.status === "naotenho";

// Atalho para pegar elementos pelo id
const $ = (id) => document.getElementById(id);

// SEGURANÇA: tudo que o usuário digita passa por aqui antes de ir para o HTML.
// Assim, se alguém digitar "<script>", aparece como texto e não executa.
function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

// Mostra um aviso rápido embaixo. Opcionalmente com um botão (ex.: "Desfazer").
function avisar(msg, botao) {
  const el = $("aviso");
  // com uma janela aberta, o resto da página fica bloqueado: o aviso vai para dentro dela
  const janela = [...document.querySelectorAll("dialog[open]:not(#acesso)")].pop() || document.body;
  if (el.parentElement !== janela) janela.append(el);
  el.textContent = msg;
  if (botao) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = botao.texto;
    b.onclick = () => { el.classList.remove("mostrar"); botao.acao(); };
    el.append(b);
  }
  el.classList.add("mostrar");
  clearTimeout(avisar.timer);
  // com botão, o aviso fica mais tempo para dar tempo de clicar
  avisar.timer = setTimeout(() => el.classList.remove("mostrar"), botao ? 8000 : 2200);
}

// Preferências pequenas guardadas no localStorage (com plano B na memória)
const prefsMemoria = {};
function lerPref(chave) {
  try { return localStorage.getItem("minha-estante-" + chave) ?? prefsMemoria[chave] ?? null; }
  catch { return prefsMemoria[chave] ?? null; }
}
function gravarPref(chave, valor) {
  prefsMemoria[chave] = String(valor);
  try { localStorage.setItem("minha-estante-" + chave, valor); } catch {}
}

// Quantos dias se passaram desde uma data "AAAA-MM-DD" (ou um número de milissegundos)
function diasDesde(data) {
  const inicio = typeof data === "number" ? new Date(data) : new Date(data + "T00:00");
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  inicio.setHours(0, 0, 0, 0);
  return Math.round((hoje - inicio) / 86400000);
}
