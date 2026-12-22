/* -----------------------------------------------------------------
   PARTE P — TEMA E ATALHOS DE TECLADO
------------------------------------------------------------------ */
/* Paletas (cores): "auto" segue o sistema (clara de dia, escura à noite).
   Trocar de paleta = mudar o atributo data-paleta do <html>; o CSS faz o resto. */
const PALETAS = { auto: "Automático", clara: "Clara", escura: "Escura", gibi: "Gibi" };
const COR_BARRA = { clara: "#0670b8", escura: "#0a4f86", gibi: "#faf6ee" };   // cor da barra do celular

function aplicarTema() {
  let tema = lerPref("tema") || "auto";
  if (tema === "claro") tema = "clara";            // nomes da versão anterior
  if (tema === "escuro") tema = "escura";
  if (!PALETAS[tema]) tema = "auto";
  if (tema === "auto") delete document.documentElement.dataset.paleta;
  else document.documentElement.dataset.paleta = tema;
  const escuroSistema = matchMedia("(prefers-color-scheme: dark)").matches;
  const efetiva = tema === "auto" ? (escuroSistema ? "escura" : "clara") : tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COR_BARRA[efetiva]);
  document.querySelectorAll("[data-paleta]").forEach(b => {
    if (b.tagName === "BUTTON") b.classList.toggle("ativo", b.dataset.paleta === tema);
  });
}
document.querySelector(".menu-tema").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-paleta]");
  if (!b) return;
  gravarPref("tema", b.dataset.paleta);
  aplicarTema();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", aplicarTema);
$("btnAtalhos").addEventListener("click", () => { fecharMenu(); ATALHOS["?"](); });

$("agrupar").addEventListener("change", (e) => {
  agrupar = e.target.checked;
  gravarPref("agrupar", agrupar ? "1" : "0");
  desenhar();
});

// As abas do computador ficam presas logo abaixo do cabeçalho, que muda de altura
new ResizeObserver(([topo]) => document.documentElement.style.setProperty("--topo-altura", topo.target.offsetHeight + "px")).observe(document.querySelector(".topo"));

// Atalhos: só funcionam fora de campos de texto e sem janela aberta
const ATALHOS = {
  n: () => abrirFormulario(null),
  "/": () => $("busca").focus(),
  g: () => mudarVisao("itens"), t: () => mudarVisao("tabela"),
  s: () => mudarVisao("series"), e: () => mudarVisao("stats"), f: () => mudarVisao("faltantes"),
  "?": () => avisar("Atalhos: N novo · / buscar · G grade · T lista · S coleções · F faltantes · E números · Esc fecha"),
};
function mudarVisao(v) { visao = v; if (v !== "itens" && v !== "tabela") filtroSerie = ""; desenhar(); }

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector("dialog[open]")) return;
  if (e.target.matches("input, textarea, select, [contenteditable]")) return;
  const acao = ATALHOS[e.key.toLowerCase()];
  if (acao) { e.preventDefault(); acao(); }
});
// fecha o menu 💾 ao clicar fora dele
document.addEventListener("click", (e) => { if (!e.target.closest("#menuDados")) fecharMenu(); });
