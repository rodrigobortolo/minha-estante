/* -----------------------------------------------------------------
   PARTE R — LEITOR DE CÓDIGO DE BARRAS (câmera)
   O código de barras dos livros é o próprio ISBN (começa com 978 ou 979).
   Revistas têm outro código (ex.: 789…, 977…), igual em TODAS as edições,
   e um código pequeno ao lado ("01", "02"…) que é o número da edição.
   1. Pedimos a câmera com getUserMedia (o navegador pergunta se pode).
   2. Se o navegador tiver o leitor nativo (BarcodeDetector, ex.: Chrome no
      Android), usamos ele. Se não, carregamos a biblioteca zxing-wasm
      (js/vendor/zxing-wasm-leitor.js + zxing_reader.wasm), que lê o código
      a partir de "fotos" do vídeo. Ela também lê o número pequeno das revistas.
   3. Achou um ISBN válido duas vezes seguidas? Fecha a câmera e busca online.
   A câmera só funciona em sites com https (ou no próprio computador).
------------------------------------------------------------------ */
let fluxoCamera = null;      // o "stream" da câmera aberta
let pararLeitura = null;     // função que para a leitura em andamento
let ultimoLido = "";         // para confirmar: o mesmo código lido 2 vezes
let jaProcessados = new Set();   // modo "vários": códigos já tratados nesta sessão
let adicionados = [];            // modo "vários": o que entrou na estante
let edicaoLida = "";             // revistas: o número pequeno ao lado (código "add-on")
const ehISBN = (codigo) => /^97[89]/.test(codigo);

const statusScanner = (texto) => { $("scannerStatus").textContent = texto; };

// Confere o dígito verificador do EAN-13 (evita leituras erradas)
function ean13Valido(codigo) {
  if (!/^\d{13}$/.test(codigo)) return false;
  let soma = 0;
  for (let n = 0; n < 12; n++) soma += Number(codigo[n]) * (n % 2 ? 3 : 1);
  return (10 - (soma % 10)) % 10 === Number(codigo[12]);
}

// Carrega um arquivo .js só quando precisar (a ZXing é grande: ~400 KB)
function carregarScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Não carregou " + src));
    document.head.append(s);
  });
}

// Chamada a cada código encontrado; devolve true quando é um ISBN confirmado
function analisarCodigo(codigo, edicao = "") {
  codigo = String(codigo || "").replace(/\D/g, "");
  if (!ean13Valido(codigo)) return false;
  if (codigo !== ultimoLido) edicaoLida = "";
  if (edicao) edicaoLida = edicao;
  // (revistas: o "já lido" é conferido depois, junto com o número da edição)
  if (ehISBN(codigo) && jaProcessados.has(codigo)) {
    statusScanner(`Esse (${codigo}) já foi lido. Aponte para o próximo livro.`);
    return false;
  }
  if (codigo !== ultimoLido) {           // primeira leitura: espera confirmar
    ultimoLido = codigo;
    statusScanner(`Lendo ${codigo}… segure firme.`);
    return false;
  }
  return true;
}

async function abrirScanner(cameraId = "") {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    avisar("A câmera só funciona no site publicado (https) ou abrindo pelo computador.");
    return;
  }
  ultimoLido = "";
  $("scanner").classList.remove("lido");
  // "escanear vários" só aparece quando o leitor NÃO foi aberto de dentro do formulário
  $("opcaoVarios").hidden = $("janela").open;
  $("opcaoLoja").hidden = $("janela").open;
  if ($("janela").open) $("modoLoja").checked = false;
  $("lojaResultado").hidden = true;
  if (typeof ultimoNaLoja !== "undefined") ultimoNaLoja = "";
  if ($("janela").open) $("modoVarios").checked = false;
  if (!$("scanner").open) { adicionados = []; $("scannerLista").innerHTML = ""; $("scanner").showModal(); }
  statusScanner("Abrindo a câmera… (se o navegador perguntar, clique em Permitir)");
  try {
    const video = $("scannerVideo");
    await abrirCamera(video, cameraId);
    // laço: no modo "vários", continua lendo até você fechar
    while ($("scanner").open) {
      const isbn = await procurarISBN(video);
      if (!isbn) return;                  // cancelado
      if ($("modoLoja").checked) {        // MODO LOJA: só consulta, não salva nada
        let extra = edicaoLida;
        if (!ehISBN(isbn) && !extra) extra = await lerEdicaoComZXing(video, isbn, 2500);
        statusScanner("🛒 Modo loja: aponte para o próximo código.");
        await consultarNaLoja(isbn, extra);
        ultimoLido = ""; edicaoLida = "";
        await new Promise(r => setTimeout(r, 700));
        continue;
      }
      if (!ehISBN(isbn)) {                // REVISTA
        const continuar = await tratarRevista(video, isbn);
        if (continuar) continue;
        return;
      }
      navigator.vibrate?.(120);           // vibra no celular, se puder
      if ($("modoVarios").checked) {
        jaProcessados.add(isbn);
        await adicionarRapido(isbn);
        ultimoLido = "";
        await new Promise(r => setTimeout(r, 900));   // pausa para trocar de livro
        continue;
      }
      // modo normal: fecha e preenche o formulário
      $("scanner").classList.add("lido");
      statusScanner(`✅ ISBN ${isbn}`);
      // número pequeno ao lado do ISBN (2 dígitos): em coleções costuma ser o volume
      const numeroNoCodigo = /^\d{2}$/.test(edicaoLida) ? Number(edicaoLida) : null;
      setTimeout(async () => {
        fecharScanner();
        if (!$("janela").open) abrirFormulario(null);
        $("termoOnline").value = isbn;
        await buscarOnlineComBotao();
        conferirNumeroDoCodigo(numeroNoCodigo);
      }, 400);
      return;
    }
  } catch (erro) {
    const negou = erro && (erro.name === "NotAllowedError" || erro.name === "SecurityError");
    statusScanner(negou
      ? "Sem permissão para usar a câmera. Libere nas configurações do navegador (ícone do cadeado) e tente de novo."
      : erro && erro.name === "NotFoundError" ? "Nenhuma câmera encontrada neste aparelho."
      : "Não consegui usar a câmera: " + (erro?.message || erro));
  }
}

// Liga a câmera e mostra a imagem no <video>
async function abrirCamera(video, cameraId = "") {
  const pedido = { audio: false, video: cameraId
    ? { deviceId: { exact: cameraId } }
    : { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } };   // câmera de trás (alta resolução ajuda a ler o número pequeno das revistas)
  fluxoCamera = await navigator.mediaDevices.getUserMedia(pedido);
  video.srcObject = fluxoCamera;
  await video.play();
  await listarCameras();
}

// Fica procurando um ISBN na imagem da câmera. Devolve o ISBN (ou null se cancelar).
async function procurarISBN(video) {
  statusScanner(adicionados.length || $("modoVarios").checked
    ? "Aponte para o próximo código de barras…"
    : TEXTO_APONTE);

  return new Promise(async (resolve, reject) => {
    let ativo = true;
    pararLeitura = () => { ativo = false; resolve(null); };

    // 1º caminho: leitor nativo do navegador
    if ("BarcodeDetector" in window) {
      try {
        const formatos = await BarcodeDetector.getSupportedFormats();
        if (formatos.includes("ean_13")) {
          const detector = new BarcodeDetector({ formats: ["ean_13"] });
          const procurar = async () => {
            if (!ativo) return;
            try {
              for (const c of await detector.detect(video)) {
                if (analisarCodigo(c.rawValue)) { ativo = false; return resolve(ultimoLido); }
              }
            } catch {}
            setTimeout(procurar, 150);
          };
          return procurar();
        }
      } catch {}
    }

    // 2º caminho: biblioteca zxing-wasm (tira "fotos" do vídeo e procura o código)
    try {
      statusScanner("Carregando o leitor…");
      await prepararLeitorWasm();
      if (!ativo) return;
      statusScanner(TEXTO_APONTE);
      const procurar = async () => {
        if (!ativo) return;
        for (const { codigo, extra } of await lerQuadro(video)) {
          if (analisarCodigo(codigo, extra)) { ativo = false; return resolve(ultimoLido); }
        }
        setTimeout(procurar, 120);
      };
      procurar();
    } catch (erro) {
      reject(erro);
    }
  });
}

const TEXTO_APONTE = "Aponte para o código de barras (livro: começa com 978; revista: inclua o número pequeno da edição).";

// Carrega a zxing-wasm e diz onde está o arquivo .wasm (no nosso site, não num CDN)
async function prepararLeitorWasm() {
  await carregarScript("js/vendor/zxing-wasm-leitor.js");
  if (!prepararLeitorWasm.feito) {
    ZXingWASM.prepareZXingModule({
      overrides: { locateFile: (arquivo, prefixo) => arquivo.endsWith(".wasm") ? "js/vendor/zxing_reader.wasm" : prefixo + arquivo },
    });
    prepararLeitorWasm.feito = true;
  }
}

// Tira uma "foto" do vídeo e procura códigos EAN-13 nela.
// Devolve [{ codigo: "7897653516940", extra: "02" }]. "extra" é o número
// pequeno ao lado (2 dígitos = edição da revista; 5 = às vezes o preço do livro).
const quadro = document.createElement("canvas");
async function lerQuadro(video) {
  if (!video.videoWidth) return [];
  const escala = Math.min(1, 1920 / video.videoWidth);
  quadro.width = Math.round(video.videoWidth * escala);
  quadro.height = Math.round(video.videoHeight * escala);
  const ctx = quadro.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, quadro.width, quadro.height);
  try {
    const achados = await ZXingWASM.readBarcodes(ctx.getImageData(0, 0, quadro.width, quadro.height),
      { formats: ["EAN13"], eanAddOnSymbol: "Read", tryHarder: true, maxNumberOfSymbols: 4 });
    return achados.filter(r => r.isValid !== false && /^\d{13}/.test(r.text))
      .map(r => ({ codigo: r.text.slice(0, 13), extra: r.text.slice(13).replace(/\D/g, "") }))
      .sort((a, b) => b.extra.length - a.extra.length);   // com o número pequeno primeiro
  } catch { return []; }
}

// O leitor nativo do celular não lê o número pequeno. Então, depois de achar
// o código da revista, damos até 3 segundos para a zxing-wasm ler o número.
async function lerEdicaoComZXing(video, codigo, tempo = 4500) {
  try { await prepararLeitorWasm(); } catch { return ""; }
  statusScanner(`📰 Revista ${codigo}. Lendo o número da edição… mostre o número pequeno à direita do código.`);
  const ate = Date.now() + tempo;
  while (Date.now() < ate && $("scanner").open) {
    const achado = (await lerQuadro(video)).find(r => r.codigo === codigo && /^(\d{2}|\d{5})$/.test(r.extra));
    if (achado) return achado.extra;
    await new Promise(r => setTimeout(r, 120));
  }
  return "";
}

// "02" → 2 ; "00123" (5 dígitos: às vezes preço ou edição) → 123
const numeroEdicao = (ed) => (ed ? Number(ed) || null : null);

// Revistas que você já cadastrou com este código
function revistaConhecida(codigo) {
  const doCodigo = itens.filter(i => i.codigoBarras === codigo);
  if (!doCodigo.length) return null;
  const base = [...doCodigo].sort((a, b) => (b.volume || 0) - (a.volume || 0))[0];
  return { base, doCodigo };
}

function presetRevista(codigo, edicao) {
  const conhecida = revistaConhecida(codigo);
  const b = conhecida ? conhecida.base : null;
  const serie = b ? (b.serie || b.titulo.replace(/\s*#?\d+\s*$/, "")) : "";
  const s = serie ? calcularSeries().find(x => x.chave === chaveSerie(serie)) : null;
  return {
    tipo: b?.tipo || "revista", codigoBarras: codigo, volume: edicao || "",
    // sem o número da edição, o título fica só com o nome; ao digitar o Volume ele completa sozinho
    serie, titulo: serie ? (edicao ? `${serie} ${edicao}` : serie) : "",
    editora: b?.editora || "", autor: b?.autor || "", totalSerie: b?.totalSerie || "",
    capaSugerida: (s && edicao && s.capasVolumes[edicao]) || "",
  };
}

// Leu um código que não é de livro: trata como revista.
// Devolve true se o leitor deve continuar (modo "vários").
async function tratarRevista(video, codigo) {
  let edicao = edicaoLida;
  if (!edicao) edicao = await lerEdicaoComZXing(video, codigo);
  const num = numeroEdicao(edicao);
  const chave = `${codigo}-${num || "?"}`;
  const conhecida = revistaConhecida(codigo);
  const jaTem = num && conhecida && conhecida.doCodigo.find(i => i.volume === num);
  navigator.vibrate?.(120);

  if ($("modoVarios").checked) {
    if (jaProcessados.has(chave)) {
      statusScanner(`Essa edição já foi lida. Aponte para a próxima.`);
    } else {
      jaProcessados.add(chave);
      if (jaTem) registrarLeitura(`↩️ Já estava na estante: ${jaTem.titulo}`, "repetido");
      else if (conhecida && num) {
        const p = presetRevista(codigo, num);
        const item = { id: novoId(), tipo: "revista", status: "tenho", titulo: p.titulo, serie: p.serie, volume: num,
          editora: p.editora, autor: p.autor, totalSerie: p.totalSerie || null, codigoBarras: codigo,
          capa: p.capaSugerida, nota: 0, tags: [], generos: [], favorito: false, criadoEm: Date.now(),
          origem: { titulo: "manual", serie: "manual", volume: "manual" } };
        await bd.salvar(item);
        await recarregar();
        adicionados.push(item.id);
        $("scannerTitulo").textContent = `📷 ${adicionados.length} adicionado${adicionados.length > 1 ? "s" : ""}`;
        registrarLeitura(`✅ ${item.titulo}`, "ok");
      } else {
        registrarLeitura(conhecida
          ? `❓ ${conhecida.base.serie || conhecida.base.titulo}: não li o número da edição`
          : `📰 Revista nova (${codigo}${num ? ", edição " + num : ""})`, "falhou", "", { codigo, num });
      }
    }
    ultimoLido = ""; edicaoLida = "";
    await new Promise(r => setTimeout(r, 900));
    return true;
  }

  // modo normal: fecha o leitor e abre o formulário (ou a ficha, se já tiver)
  $("scanner").classList.add("lido");
  statusScanner(`✅ Revista ${codigo}${num ? " · edição " + num : ""}`);
  await new Promise(r => setTimeout(r, 400));
  fecharScanner();
  if (jaTem) {
    avisar(`📰 Você já tem: ${jaTem.titulo}`);
    abrirFicha(jaTem.id);
    return false;
  }
  abrirFormularioRevista(codigo, num);
  return false;
}

function abrirFormularioRevista(codigo, num) {
  const conhecida = revistaConhecida(codigo);
  if ($("janela").open && !editandoId) {
    // leitor aberto de dentro do formulário: só preenche os campos
    const p = presetRevista(codigo, num);
    for (const [campo, valor] of Object.entries(p)) {
      if (campo !== "capaSugerida" && form.elements[campo] && valor !== "" && (!form.elements[campo].value || campo === "volume" || campo === "codigoBarras"))
        form.elements[campo].value = valor;
    }
  } else {
    abrirFormulario(null, presetRevista(codigo, num));
  }
  const nome = conhecida ? escapar(conhecida.base.serie || conhecida.base.titulo) : "";
  $("resultadosOnline").innerHTML = conhecida
    ? `<p>📰 Revista reconhecida: <b>${nome}</b>${num ? `, edição <b>${num}</b>` : ""}.
       ${num ? "Confira e salve." : "Não consegui ler o número pequeno da edição: digite no campo <b>Volume</b>."}</p>`
    : `<p>📰 Isso é um <b>código de revista</b> (${codigo})${num ? `, edição <b>${num}</b>` : ""}.
       Não existe base online de revistas, então preencha o <b>Título</b> e a <b>Série</b> (o nome da revista) uma vez:
       nas próximas edições o app reconhece sozinho pelo código.</p>
       ${num ? "" : `<p class="dica">Não li o número pequeno da edição: digite no campo <b>Volume</b>.</p>`}`;
  tituloAutomatico = !!conhecida;          // o título acompanha o número digitado
  if (!num) setTimeout(() => form.elements.volume.focus(), 50);
}

// Mostra a lista de câmeras quando o aparelho tem mais de uma
async function listarCameras() {
  try {
    const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
    const sel = $("scannerCamera");
    sel.hidden = cameras.length < 2;
    const atual = fluxoCamera?.getVideoTracks()[0]?.getSettings().deviceId;
    sel.innerHTML = cameras.map((c, n) =>
      `<option value="${escapar(c.deviceId)}" ${c.deviceId === atual ? "selected" : ""}>${escapar(c.label || "Câmera " + (n + 1))}</option>`).join("");
  } catch {}
}

function desligarCamera() {
  pararLeitura?.();
  pararLeitura = null;
  fluxoCamera?.getTracks().forEach(t => t.stop());
  fluxoCamera = null;
  $("scannerVideo").srcObject = null;
}
function fecharScanner() {
  desligarCamera();
  if ($("scanner").open) $("scanner").close();
}

/* ---- Modo "escanear vários": busca e já salva cada livro ---- */
function registrarLeitura(texto, tipo, isbn = "", revista = null) {
  const li = document.createElement("li");
  li.className = tipo;
  li.textContent = texto;
  if (isbn || revista) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "link"; b.textContent = "adicionar à mão";
    if (isbn) b.dataset.isbnManual = isbn;
    if (revista) { b.dataset.revistaCodigo = revista.codigo; b.dataset.revistaNum = revista.num || ""; }
    li.append(" ", b);
  }
  $("scannerLista").prepend(li);
  statusScanner(texto);
}

async function adicionarRapido(isbn) {
  const jaTinha = acharDuplicado(null, "", 0, isbn);
  if (jaTinha) return registrarLeitura(`↩️ Já estava na estante: ${jaTinha.titulo}`, "repetido");
  statusScanner(`🔎 Buscando ${isbn}…`);
  let r = null;
  try { [r] = await buscarPorISBN(isbn); } catch {}
  if (!r) return registrarLeitura(`❓ ${isbn}: não achei online`, "falhou", isbn);
  const item = itemDoResultado(r);
  const repetido = acharDuplicado(null, item.titulo, item.volume, "");
  if (repetido) return registrarLeitura(`↩️ Já estava na estante: ${repetido.titulo}`, "repetido");
  await bd.salvar(item);
  await recarregar();
  adicionados.push(item.id);
  $("scannerTitulo").textContent = `📷 ${adicionados.length} adicionado${adicionados.length > 1 ? "s" : ""}`;
  registrarLeitura(`✅ ${item.titulo}${item.serie && item.volume ? ` (vol. ${item.volume})` : ""}`, "ok");
}

// "adicionar à mão": fecha o leitor e abre o formulário com o ISBN
$("scannerLista").addEventListener("click", (e) => {
  if (e.target.dataset.revistaCodigo) {
    fecharScanner();
    return abrirFormularioRevista(e.target.dataset.revistaCodigo, Number(e.target.dataset.revistaNum) || null);
  }
  const isbn = e.target.dataset.isbnManual;
  if (!isbn) return;
  fecharScanner();
  abrirFormulario(null);
  form.elements.isbn.value = isbn;
});

$("scannerFechar").addEventListener("click", fecharScanner);
// ao fechar (Cancelar, Esc…): desliga a câmera e mostra o resumo do modo "vários"
$("scanner").addEventListener("close", () => {
  desligarCamera();
  if (adicionados.length) avisar(`📷 ${adicionados.length} ${adicionados.length === 1 ? "item adicionado" : "itens adicionados"} pela câmera.`);
  $("scannerTitulo").textContent = "📷 Ler código de barras";
  adicionados = [];
  jaProcessados = new Set();
});
// trocou de câmera: desliga a atual e abre a escolhida
$("scannerCamera").addEventListener("change", (e) => {
  desligarCamera();
  abrirScanner(e.target.value);
});

$("btnScanner").addEventListener("click", () => abrirScanner());
$("btnEscanear").addEventListener("click", () => abrirScanner());

// O código tinha um número pequeno (ex.: "05") e a busca trouxe outro volume
// (ex.: 10)? Pode ser cadastro errado na base: avisamos para você conferir.
function conferirNumeroDoCodigo(numero) {
  if (!numero || !$("janela").open) return;
  const d = form.elements;
  const volume = Number(d.volume.value) || null;
  const caixa = $("resultadosOnline");
  if (!volume) {
    d.volume.value = numero;           // a busca não trouxe volume: usamos o do código
    caixa.insertAdjacentHTML("beforeend", `<p class="dica">🔢 Usei o volume <b>${numero}</b> do número pequeno ao lado do código de barras.</p>`);
  } else if (volume !== numero) {
    caixa.insertAdjacentHTML("beforeend", `
      <p class="alerta-dados">⚠️ O número ao lado do código de barras é <b>${numero}</b>, mas a busca trouxe o volume <b>${volume}</b>.
      A base online pode ter este ISBN cadastrado errado: confira o título e o volume antes de salvar.</p>`);
  }
}
