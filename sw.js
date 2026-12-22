/* -----------------------------------------------------------------
   SERVICE WORKER — o que faz o site abrir SEM INTERNET
   É um script que o navegador roda "por trás" do site e que
   intercepta os pedidos de arquivos (fetch).
   Estratégia "rede primeiro":
   • com internet → pega o arquivo novo do servidor e guarda uma cópia;
   • sem internet → entrega a cópia guardada.
   Assim você sempre vê a versão mais nova quando está online,
   e o site continua abrindo offline.
   Ao mudar a lista de arquivos, aumente o número da VERSAO.
------------------------------------------------------------------ */
const VERSAO = "estante-v33";
const ARQUIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/estilo.css",
  "js/00-config.js",
  "js/00-acesso.js",
  "js/00-entrada.js",
  "js/01-banco.js",
  "js/02-estado.js",
  "js/02-perfis.js",
  "js/03-grade.js",
  "js/04-colecao-faltantes.js",
  "js/05-filtros-alertas.js",
  "js/06-tabela-estatisticas.js",
  "js/07-series-ficha.js",
  "js/08-formulario.js",
  "js/09-cliques.js",
  "js/10-backup-planilha.js",
  "js/11-tema-atalhos.js",
  "js/12-busca-online.js",
  "js/13-lote.js",
  "js/14-inicio.js",
  "js/15-camera.js",
  "js/16-nuvem.js",
  "js/17-app.js",
  "js/18-colecoes-extra.js",
  "js/19-pagina-inicial.js",
  "js/20-arrumar-loja.js",
  "js/21-retrospectiva.js",
  "js/22-anilist.js",
  "js/23-situacao.js",
  "js/24-capas-pasta.js",
  "js/vendor/supabase.js",
  "js/vendor/zxing-wasm-leitor.js",
  "js/vendor/zxing_reader.wasm",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "icones/favicon-32.png",
];

// 1. Instalação: guarda todos os arquivos do site
self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(VERSAO).then(cache => cache.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

// 2. Ativação: apaga as cópias de versões antigas
//    (só as DESTE app: o endereço github.io é dividido com os outros)
self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n.startsWith("estante-") && n !== VERSAO).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// 3. Cada pedido de arquivo passa por aqui
self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;                       // só leituras
  const url = new URL(pedido.url);
  const doSite = url.origin === self.location.origin;
  const fonte = url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com");
  if (!doSite && !fonte) return;                             // APIs (Supabase, buscas): direto na rede

  evento.respondWith(
    // "no-cache": sempre pergunta ao site se o arquivo mudou (assim a versão nova chega na hora)
    fetch(doSite ? new Request(pedido.url, { cache: "no-cache", credentials: pedido.credentials }) : pedido)
      .then(resposta => {
        if (resposta.ok || resposta.type === "opaque") {
          const copia = resposta.clone();
          caches.open(VERSAO).then(cache => cache.put(pedido, copia));
        }
        return resposta;
      })
      .catch(() => caches.match(pedido, { ignoreSearch: true })
        .then(guardada => guardada || (pedido.mode === "navigate" ? caches.match("index.html") : undefined)))
  );
});
