/* -----------------------------------------------------------------
   PARTE T — APP INSTALÁVEL (PWA)
   • Registra o service worker (sw.js), que guarda os arquivos do site
     para ele abrir mesmo sem internet.
   • Mostra o botão "📲 Instalar" quando o navegador permite instalar
     (Chrome e Edge no PC e no Android). No iPhone: Compartilhar →
     "Adicionar à Tela de Início".
------------------------------------------------------------------ */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  // espera a página carregar para não atrasar a abertura
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(erro => console.warn("Service worker não registrou:", erro));
  });
}

// Quando uma versão nova do site assume, oferece recarregar
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    avisar("✨ Chegou uma versão nova do site.", { texto: "Recarregar", acao: () => location.reload() });
  });
}

// Menu ⋯ → "Buscar versão nova": apaga as cópias guardadas e recarrega.
// (Seus itens NÃO ficam nessas cópias: eles estão no banco do navegador e na nuvem.)
$("btnAtualizarApp").addEventListener("click", async () => {
  fecharMenu();
  avisar("🔄 Buscando a versão mais nova…");
  try {
    const registro = await navigator.serviceWorker?.getRegistration();
    await registro?.update();
    if (window.caches) for (const nome of await caches.keys()) if (nome.startsWith("estante-")) await caches.delete(nome);   // só as deste app
  } catch (erro) { console.warn(erro); }
  location.reload();
});

let pedidoInstalacao = null;   // o navegador entrega isto quando dá para instalar

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();          // não mostra o aviso padrão; usamos o nosso botão
  pedidoInstalacao = e;
  $("btnInstalar").hidden = false;
});

$("btnInstalar").addEventListener("click", async () => {
  if (!pedidoInstalacao) return;
  pedidoInstalacao.prompt();
  const { outcome } = await pedidoInstalacao.userChoice;
  if (outcome === "accepted") avisar("📲 Instalando a Minha Estante…");
  pedidoInstalacao = null;
  $("btnInstalar").hidden = true;
});

window.addEventListener("appinstalled", () => {
  $("btnInstalar").hidden = true;
  avisar("📲 Pronto! A Minha Estante foi instalada como app.");
});
