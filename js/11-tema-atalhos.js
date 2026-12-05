/* -----------------------------------------------------------------
   PARTE P — TEMA E ATALHOS DE TECLADO
------------------------------------------------------------------ */
const TEMAS = { auto: ["🌓", "Tema automático (segue o sistema)"], claro: ["☀️", "Tema claro"], escuro: ["🌙", "Tema escuro"] };

function aplicarTema() {
  const tema = lerPref("tema") || "auto";
  if (tema === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = tema === "escuro" ? "dark" : "light";
  $("btnTema").textContent = TEMAS[tema][0];
  $("btnTema").title = TEMAS[tema][1] + " — clique para trocar";
}
$("btnTema").addEventListener("click", () => {
  const ordem = ["auto", "claro", "escuro"];
  const atual = lerPref("tema") || "auto";
  gravarPref("tema", ordem[(ordem.indexOf(atual) + 1) % 3]);
  aplicarTema();
  avisar(TEMAS[lerPref("tema")][1]);
});

$("agrupar").addEventListener("change", (e) => {
  agrupar = e.target.checked;
  gravarPref("agrupar", agrupar ? "1" : "0");
  desenhar();
});

// Atalhos: só funcionam fora de campos de texto e sem janela aberta
const ATALHOS = {
  n: () => abrirFormulario(null),
  "/": () => $("busca").focus(),
  g: () => mudarVisao("itens"), t: () => mudarVisao("tabela"),
  s: () => mudarVisao("series"), e: () => mudarVisao("stats"), f: () => mudarVisao("faltantes"),
  "?": () => avisar("Atalhos: N novo · / buscar · G grade · T tabela · S séries · F faltantes · E estatísticas · Esc fecha"),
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
