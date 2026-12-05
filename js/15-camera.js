/* -----------------------------------------------------------------
   PARTE R — LEITOR DE CÓDIGO DE BARRAS (câmera)
   O código de barras dos livros é o próprio ISBN (começa com 978 ou 979).
   1. Pedimos a câmera com getUserMedia (o navegador pergunta se pode).
   2. Se o navegador tiver o leitor nativo (BarcodeDetector, ex.: Chrome no
      Android), usamos ele. Se não, carregamos a biblioteca ZXing
      (js/vendor/zxing-browser.min.js), que lê o código a partir do vídeo.
   3. Achou um ISBN válido duas vezes seguidas? Fecha a câmera e busca online.
   A câmera só funciona em sites com https (ou no próprio computador).
------------------------------------------------------------------ */
let fluxoCamera = null;      // o "stream" da câmera aberta
let pararLeitura = null;     // função que para a leitura em andamento
let ultimoLido = "";         // para confirmar: o mesmo código lido 2 vezes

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
function analisarCodigo(codigo) {
  codigo = String(codigo || "").replace(/\D/g, "");
  if (!ean13Valido(codigo)) return false;
  if (!/^97[89]/.test(codigo)) {
    statusScanner(codigo.startsWith("977")
      ? `Li ${codigo}: é código de revista (ISSN), não dá para buscar online. Se tiver, procure outro que comece com 978.`
      : `Li ${codigo}, mas não é ISBN de livro. Procure o código que começa com 978 ou 979.`);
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
  if (!$("scanner").open) $("scanner").showModal();
  statusScanner("Abrindo a câmera… (se o navegador perguntar, clique em Permitir)");
  try {
    const isbn = await lerISBN($("scannerVideo"), cameraId);
    if (!isbn) return;                    // cancelado
    $("scanner").classList.add("lido");
    statusScanner(`✅ ISBN ${isbn}`);
    navigator.vibrate?.(120);             // vibra no celular, se puder
    setTimeout(() => {
      fecharScanner();
      if (!$("janela").open) abrirFormulario(null);
      $("termoOnline").value = isbn;
      buscarOnlineComBotao();
    }, 400);
  } catch (erro) {
    const negou = erro && (erro.name === "NotAllowedError" || erro.name === "SecurityError");
    statusScanner(negou
      ? "Sem permissão para usar a câmera. Libere nas configurações do navegador (ícone do cadeado) e tente de novo."
      : erro && erro.name === "NotFoundError" ? "Nenhuma câmera encontrada neste aparelho."
      : "Não consegui usar a câmera: " + (erro?.message || erro));
  }
}

// Abre a câmera e fica procurando um ISBN. Devolve o ISBN (ou null se cancelar).
async function lerISBN(video, cameraId = "") {
  const pedido = { audio: false, video: cameraId
    ? { deviceId: { exact: cameraId } }
    : { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } };   // câmera de trás

  fluxoCamera = await navigator.mediaDevices.getUserMedia(pedido);
  video.srcObject = fluxoCamera;
  await video.play();
  await listarCameras();
  statusScanner("Aponte para o código de barras atrás do livro (o que começa com 978).");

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

    // 2º caminho: biblioteca ZXing
    try {
      statusScanner("Carregando o leitor…");
      await carregarScript("js/vendor/zxing-browser.min.js");
      if (!ativo) return;
      statusScanner("Aponte para o código de barras atrás do livro (o que começa com 978).");
      const leitor = new ZXingBrowser.BrowserMultiFormatReader();
      const controles = await leitor.decodeFromVideoElement(video, (resultado) => {
        if (ativo && resultado && analisarCodigo(resultado.getText())) {
          ativo = false;
          controles.stop();
          resolve(ultimoLido);
        }
      });
      const pararAntigo = pararLeitura;
      pararLeitura = () => { controles.stop(); pararAntigo(); };
    } catch (erro) {
      reject(erro);
    }
  });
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

$("scannerFechar").addEventListener("click", fecharScanner);
$("scanner").addEventListener("close", desligarCamera);      // Esc também desliga a câmera
// trocou de câmera: desliga a atual e abre a escolhida
$("scannerCamera").addEventListener("change", (e) => {
  desligarCamera();
  abrirScanner(e.target.value);
});

$("btnScanner").addEventListener("click", () => abrirScanner());
$("btnEscanear").addEventListener("click", () => { abrirFormulario(null); abrirScanner(); });
