/* -----------------------------------------------------------------
   PARTE D — FORMULÁRIO (criar e editar)
------------------------------------------------------------------ */
const form = $("formulario");

// preset: valores para começar um item novo (ex.: próximo volume de uma coleção)
function abrirFormulario(item, preset = null) {
  form.reset();
  $("maisDetalhes").open = false;
  // lojas que você já usou viram sugestões
  $("listaLojas").innerHTML = [...new Set(itens.map(i => (i.lojaCompra || "").trim()).filter(Boolean))].sort()
    .map(l => `<option value="${escapar(l)}">`).join("");
  tituloAutomatico = false;
  form.elements.codigoBarras.value = "";   // campo escondido: o reset não limpa
  limparBusca();
  limparOrigem();
  capaOrigem = item?.origem?.capa || (item?.capa ? "manual" : "");
  fonteAtual = item?.fonteDados || "";
  ignorarDuplicado = false;
  $("avisoDuplicado").hidden = true;
  editandoId = item ? item.id : null;
  colecaoFixa = !item && preset && preset.serie ? { serie: preset.serie, volume: preset.volume } : null;
  capaAtual = item?.capa || "";
  $("tituloJanela").textContent = item ? "Editar item" : "Novo item";

  if (item) {
    // preenche cada campo com o valor salvo
    for (const campo of ["tipo", "status", "titulo", "serie", "volume", "autor", "editora", "ano", "paginas", "isbn", "nota", "obs", "totalSerie", "codigoBarras"]) {
      form.elements[campo].value = item[campo] ?? "";
    }
    form.elements.preco.value = item.preco ?? "";
    form.elements.ganhei.checked = Boolean(item.ganhei);
    for (const campo of ["dataCompra", "lojaCompra", "valorEstimado", "estado", "numeracao"]) form.elements[campo].value = item[campo] ?? "";
    for (const caixa of form.querySelectorAll('[name="especial"]')) caixa.checked = (item.especial || []).includes(caixa.value);
    // abre a seção se tiver algo preenchido nela
    $("maisDetalhes").open = !!(item.valorEstimado || item.estado || item.numeracao || (item.especial || []).length);
    form.elements.dataLeitura.value = item.dataLeitura || "";
    form.elements.tags.value = (item.tags || []).join(", ");
    form.elements.generos.value = (item.generos || []).join(", ");
    form.elements.favorito.checked = !!item.favorito;
    // pinta de azul os campos que vieram da busca online
    for (const [campo, origem] of Object.entries(item.origem || {})) {
      if (origem === "online" && CAMPOS_ORIGEM.includes(campo))
        marcarOnline(campo, (item.fontesCampo || {})[campo] || item.fonteDados);
    }
  } else if (preset) {
    for (const [campo, valor] of Object.entries(preset)) {
      if (campo === "capaSugerida") continue;
      if (form.elements[campo] && valor !== undefined && valor !== null) form.elements[campo].value = valor;
    }
    // capa já encontrada para esse volume da coleção
    if (preset.capaSugerida) { capaAtual = preset.capaSugerida; capaOrigem = "online"; }
  }
  atualizarLegenda();
  mostrarSugestoesTags();
  mostrarPrevia();
  $("janela").showModal();
  // novo item: o cursor já vai para a busca online
  setTimeout(() => (item ? form.elements.titulo : $("termoOnline")).focus(), 0);
}

function mostrarPrevia() {
  $("previa").innerHTML = capaAtual
    ? `<img src="${escapar(capaAtual)}" alt="Prévia da capa" class="${capaOrigem === "online" ? "online" : ""}">
       <button type="button" class="link" id="btnTirarCapa" title="${capaOrigem === "online" ? "Capa da busca online" : "Capa enviada por você"}">remover</button>`
    : "";
}

// Reduz a imagem para no máx. 400px de altura antes de salvar,
// assim o banco não fica pesado. Usa um <canvas> para redesenhar.
function lerImagem(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => {
      const img = new Image();
      img.onload = () => {
        const escala = Math.min(1, 400 / img.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = reject;
      img.src = leitor.result;
    };
    leitor.onerror = reject;
    leitor.readAsDataURL(arquivo);
  });
}

form.elements.capa.addEventListener("change", async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  try {
    capaAtual = await lerImagem(arquivo);
    capaOrigem = "manual";
    mostrarPrevia();
  } catch {
    avisar("Não consegui ler essa imagem.");
  }
});

$("previa").addEventListener("click", (e) => {
  if (e.target.id === "btnTirarCapa") {
    capaAtual = "";
    capaOrigem = "";
    form.elements.capa.value = "";
    mostrarPrevia();
  }
});

/* ---- ORIGEM DOS DADOS: busca online (🌐) ou digitado à mão (✍️) ----
   Cada campo preenchido pela busca ganha a classe "online" (fica azul).
   Se você digitar nele, a classe sai e ele vira "manual".
   Ao salvar, guardamos item.origem = { autor: "online", preco: "manual", ... } */
const CAMPOS_ORIGEM = ["tipo", "titulo", "serie", "volume", "autor", "editora", "ano", "paginas", "isbn", "obs", "generos"];
let capaOrigem = "";      // "online", "manual" ou ""
let tituloAutomatico = false;   // título = "Série Volume", até você mudar o título à mão
let colecaoFixa = null;  // formulário aberto pelo "+" de um volume: { serie, volume }
let fonteAtual = "";      // de onde vieram os dados online (ex.: "BrasilAPI (cbl)")

let fontesCampos = {};    // de qual fonte veio cada campo online

// "BrasilAPI (mercado-editorial)" → "Mercado Editorial" (para caber no rótulo)
function nomeCurto(fonte) {
  return (fonte || "online")
    .replace(/BrasilAPI \(cbl\)/gi, "CBL")
    .replace(/BrasilAPI \(mercado-editorial\)/gi, "Mercado Editorial")
    .replace(/BrasilAPI \((google-books|open-library)\)/gi, (_, p) => p === "google-books" ? "Google" : "Open Library")
    .replaceAll("Google Books", "Google");
}
function marcarOnline(campo, fonte) {
  const el = form.elements[campo];
  el.classList.add("online");
  fontesCampos[campo] = fonte || fonteAtual;
  el.closest("label").dataset.fonte = nomeCurto(fontesCampos[campo]);   // aparece no rótulo
}
function limparOrigem() {
  for (const c of CAMPOS_ORIGEM) form.elements[c].classList.remove("online");
  fontesCampos = {};
}
function atualizarLegenda() {
  const algum = CAMPOS_ORIGEM.some(c => form.elements[c].classList.contains("online")) || capaOrigem === "online";
  $("legendaOrigem").hidden = !algum;
  $("legendaOrigem").innerHTML = `🌐 Campos em <b>azul</b> vieram da busca online${fonteAtual ? ` (${escapar(nomeCurto(fonteAtual))})` : ""}.
    Se alterar, viram seus.`;
}
// digitou num campo azul? ele deixa de ser "online"
form.addEventListener("input", (e) => {
  if (e.target.classList.contains("online")) { e.target.classList.remove("online"); atualizarLegenda(); }
});
form.addEventListener("change", (e) => {
  if (e.target.tagName === "SELECT" && e.target.classList.contains("online")) { e.target.classList.remove("online"); atualizarLegenda(); }
});

/* ---- Detector de duplicados ----
   Dois itens são "o mesmo" se tiverem o mesmo ISBN, ou o mesmo título e volume.
   Para comparar títulos, tiramos acentos, maiúsculas e pontuação:
   "Maus: A História" e "maus a historia" viram "mausahistoria". */
let ignorarDuplicado = false;

function normalizar(texto) {
  return String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                      .toLowerCase().replace(/[^a-z0-9]/g, "");
}
function isbnPadrao(isbn) {
  const limpo = String(isbn ?? "").replace(/[^0-9Xx]/g, "").toUpperCase();
  return limpo.length === 10 ? isbn10para13(limpo) : limpo;
}
function acharDuplicado(id, titulo, volume, isbn) {
  const meuIsbn = isbnPadrao(isbn);
  const meuTitulo = normalizar(titulo);
  return itens.find(x => x.id !== id && (
    (meuIsbn && isbnPadrao(x.isbn) === meuIsbn) ||
    (meuTitulo && normalizar(x.titulo) === meuTitulo && (x.volume || 0) === (Number(volume) || 0))
  ));
}

// Confere o formulário e mostra (ou esconde) o aviso amarelo
function checarDuplicado() {
  const d = form.elements;
  const dup = acharDuplicado(editandoId, d.titulo.value, d.volume.value, d.isbn.value);
  const caixa = $("avisoDuplicado");
  caixa.hidden = !dup || ignorarDuplicado;
  if (dup) caixa.innerHTML = `
    <span>⚠️ Você já tem este item: <b>${escapar(dup.titulo)}</b>${dup.volume ? " #" + dup.volume : ""}
      (${STATUS[dup.status] || ""}).</span>
    <button type="button" class="btn" data-dup-abrir="${dup.id}">Ver o existente</button>
    <button type="button" class="btn" data-dup-salvar>Salvar mesmo assim</button>`;
  return dup;
}
for (const campo of ["titulo", "volume", "isbn"]) {
  form.elements[campo].addEventListener("change", checarDuplicado);
}
$("avisoDuplicado").addEventListener("click", (e) => {
  if (e.target.dataset.dupAbrir) {
    $("janela").close();
    abrirFicha(e.target.dataset.dupAbrir);
  }
  if (e.target.hasAttribute("data-dup-salvar")) {
    ignorarDuplicado = true;
    form.requestSubmit();          // envia o formulário de novo, agora ignorando o aviso
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = form.elements;
  // tem repetido e o usuário ainda não confirmou? mostra o aviso e para aqui
  if (!ignorarDuplicado && checarDuplicado()) {
    const caixa = $("avisoDuplicado");
    caixa.classList.remove("piscar"); void caixa.offsetWidth; caixa.classList.add("piscar");
    return;
  }
  const antigo = itens.find(i => i.id === editandoId);

  const item = {
    ...(antigo || {}),     // mantém campos que não estão no formulário (página atual, início…)
    id: editandoId || novoId(),                  // gera um id único
    tipo: d.tipo.value,
    status: d.status.value,
    titulo: d.titulo.value.trim(),
    serie: d.serie.value.trim(),
    volume: d.volume.value ? Number(d.volume.value) : null,
    autor: d.autor.value.trim(),
    editora: d.editora.value.trim(),
    ano: d.ano.value ? Number(d.ano.value) : null,
    paginas: d.paginas.value ? Number(d.paginas.value) : null,
    totalSerie: d.totalSerie.value ? Number(d.totalSerie.value) : null,
    isbn: d.isbn.value.replace(/[^0-9Xx]/g, ""),  // guarda só números
    codigoBarras: d.codigoBarras.value,           // revistas (igual em todas as edições)
    nota: Number(d.nota.value),
    obs: d.obs.value.trim(),
    capa: capaAtual,
    preco: d.preco.value ? Number(d.preco.value) : null,
    ganhei: d.ganhei.checked,
    dataCompra: d.dataCompra.value || "",
    lojaCompra: d.lojaCompra.value.trim(),
    valorEstimado: d.valorEstimado.value ? Number(d.valorEstimado.value) : null,
    estado: d.estado.value,
    especial: [...form.querySelectorAll('[name="especial"]:checked')].map(c => c.value),
    numeracao: d.numeracao.value.trim(),
    // marcou como "Lido" e não pôs a data? usamos hoje
    dataLeitura: d.dataLeitura.value,     // pode ficar vazio ("não lembro")
    // "a, b,, A " → ["a", "b"] (sem vazios e sem repetidos, ignorando maiúsculas)
    tags: [...new Map(d.tags.value.split(",").map(t => t.trim()).filter(Boolean)
            .map(t => [t.toLowerCase(), t])).values()],
    favorito: d.favorito.checked,
    generos: listaUnica(d.generos.value),
    criadoEm: antigo ? antigo.criadoEm : Date.now(),
  };
  if (!item.titulo) return;
  if (item.status === "lendo" && !item.dataInicio) item.dataInicio = hojeISO();

  // registra a origem de cada campo preenchido
  const origem = {};
  const preenchido = (v) => v !== null && v !== undefined && v !== "" && v !== 0 && !(Array.isArray(v) && !v.length);
  for (const campo of CAMPOS_ORIGEM) {
    if (preenchido(item[campo])) origem[campo] = d[campo].classList.contains("online") ? "online" : "manual";
  }
  for (const campo of ["preco", "nota", "dataLeitura", "totalSerie", "dataCompra", "lojaCompra", "valorEstimado", "estado", "especial", "numeracao"]) {
    if (preenchido(item[campo])) origem[campo] = "manual";
  }
  if (item.capa) origem.capa = capaOrigem || "manual";
  item.origem = origem;
  item.fonteDados = Object.values(origem).includes("online") ? fonteAtual : "";
  // de qual fonte veio cada campo online
  item.fontesCampo = {};
  for (const [campo, o] of Object.entries(origem)) {
    if (o === "online" && fontesCampos[campo]) item.fontesCampo[campo] = fontesCampos[campo];
  }

  await bd.salvar(item);
  $("janela").close();
  avisar(antigo ? "Item atualizado!" : "Item adicionado!");
  recarregar();
});

$("btnCancelar").addEventListener("click", () => $("janela").close());

// Mostra as tags que já existem como botões; clicar adiciona ao campo
function mostrarSugestoesTags() {
  const atuais = form.elements.tags.value.split(",").map(t => t.trim().toLowerCase());
  $("sugestoesTags").innerHTML = todasAsTags()
    .filter(t => !atuais.includes(t.toLowerCase()))
    .map(t => `<button type="button" class="tag" data-sugestao="${escapar(t)}">+ ${escapar(t)}</button>`).join("");
}
$("sugestoesTags").addEventListener("click", (e) => {
  const t = e.target.dataset.sugestao;
  if (!t) return;
  e.preventDefault();       // o botão está dentro de um <label>
  const campo = form.elements.tags;
  campo.value = [campo.value.trim().replace(/,$/, ""), t].filter(Boolean).join(", ");
  mostrarSugestoesTags();
});
form.elements.tags.addEventListener("input", mostrarSugestoesTags);
$("btnNovo").addEventListener("click", () => abrirFormulario(null));

/* Título automático: em revistas e volumes de coleção, o título é "Série Nº".
   Se você digitar o Volume (ou a Série), o título acompanha, até você
   mudar o título à mão. */
form.addEventListener("input", (e) => {
  const d = form.elements;
  if (e.target === d.titulo) { tituloAutomatico = false; return; }
  if (e.target !== d.volume && e.target !== d.serie) return;
  const serie = d.serie.value.trim();
  if (!serie) return;
  const titulo = d.titulo.value.trim();
  const eraAutomatico = tituloAutomatico || !titulo || titulo === serie ||
    new RegExp("^" + serie.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*#?\\d*$", "i").test(titulo);
  if (!eraAutomatico) return;
  d.titulo.value = d.volume.value ? `${serie} ${d.volume.value}` : serie;
  tituloAutomatico = true;
});
