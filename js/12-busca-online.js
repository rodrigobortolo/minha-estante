/* -----------------------------------------------------------------
   PARTE G — BUSCA ONLINE (precisa de internet)
   • ISBN  → BrasilAPI (consulta CBL, Mercado Editorial, Google Books
             e Open Library — ótima para edições brasileiras)
             Se não achar, tenta o Google Books.
   • Texto → Google Books, filtrando livros em português do Brasil.
   As duas APIs são gratuitas e não pedem cadastro.
   Cada API devolve os dados num formato diferente, então "traduzimos"
   tudo para um formato único: { titulo, autor, editora, ano, ... }.
------------------------------------------------------------------ */
const GOOGLE_BOOKS = "https://www.googleapis.com/books/v1/volumes";

// Chave opcional da API do Google Books (em js/00-config.js: const GOOGLE_BOOKS_CHAVE = "AIza...").
// Ela não muda os dados, só garante mais consultas por dia (1.000 no plano grátis).
// Se a chave der erro (ex.: site não autorizado nela), consultamos sem ela.
const chaveGoogle = () => (typeof GOOGLE_BOOKS_CHAVE === "string" ? GOOGLE_BOOKS_CHAVE.trim() : "");
async function consultarGoogle(parametros) {
  const url = `${GOOGLE_BOOKS}?${parametros}`;
  const chave = chaveGoogle();
  if (!chave) return buscarJSON(url);
  try {
    return await buscarJSON(`${url}&key=${encodeURIComponent(chave)}`);
  } catch (erro) {
    if (/HTTP (400|403)/.test(erro.message)) {
      console.warn("Chave do Google Books recusada; consultando sem ela.", erro);
      return buscarJSON(url);
    }
    throw erro;
  }
}
let resultadosAtuais = [];
let numeroBusca = 0;   // cada busca ganha um número; respostas antigas são ignoradas

// Zera a busca online. Aumentar numeroBusca "cancela" qualquer busca
// que ainda esteja esperando resposta da internet.
function limparBusca() {
  numeroBusca++;
  resultadosAtuais = [];
  $("termoOnline").value = "";
  $("resultadosOnline").innerHTML = "";
  $("btnBuscarOnline").disabled = false;
}

// "978-85-457-0287-0" → "9788545702870"; devolve null se não for ISBN
function comoISBN(texto) {
  const limpo = texto.replace(/[\s-]/g, "").toUpperCase();
  return /^(\d{13}|\d{9}[\dX])$/.test(limpo) ? limpo : null;
}

// Só aceitamos capas em https (ou imagens enviadas pelo usuário)
function capaSegura(url) {
  if (!url) return "";
  url = String(url).replace(/^http:\/\//, "https://");
  return /^(https:\/\/|data:image\/)/.test(url) ? url : "";
}

// fetch com tempo limite: se a API demorar mais de 10 s, desiste
async function buscarJSON(url) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 10000);
  try {
    const resposta = await fetch(url, { signal: controle.signal });
    if (!resposta.ok) throw new Error("HTTP " + resposta.status);
    return await resposta.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ---- GÊNEROS ----
   As fontes mandam categorias em inglês ("Fiction / Science Fiction / General")
   ou português. Traduzimos as conhecidas e guardamos no máximo 4. */
const TRADUZ_GENERO = {
  "fiction": "Ficção", "science fiction": "Ficção científica", "fantasy": "Fantasia", "horror": "Terror",
  "mystery": "Mistério", "mystery & detective": "Policial", "detective": "Policial", "crime": "Policial",
  "thriller": "Suspense", "thrillers": "Suspense", "suspense": "Suspense", "romance": "Romance", "love stories": "Romance",
  "comics & graphic novels": "Quadrinhos", "comics": "Quadrinhos", "graphic novels": "Quadrinhos", "manga": "Mangá",
  "biography & autobiography": "Biografia", "biography": "Biografia", "history": "História", "historical": "Histórico",
  "juvenile fiction": "Infantojuvenil", "young adult fiction": "Jovem adulto", "young adult": "Jovem adulto",
  "drama": "Drama", "poetry": "Poesia", "philosophy": "Filosofia", "psychology": "Psicologia", "self-help": "Autoajuda",
  "business & economics": "Negócios", "religion": "Religião", "humor": "Humor", "action & adventure": "Aventura",
  "adventure": "Aventura", "literary criticism": "Crítica literária", "literary": "Literatura", "classics": "Clássicos",
  "dystopian": "Distopia", "dystopias": "Distopia", "social science": "Ciências sociais", "science": "Ciência",
  "true crime": "Crime real", "art": "Arte", "music": "Música", "cooking": "Culinária", "travel": "Viagem",
  "short stories": "Contos", "essays": "Ensaios", "war": "Guerra", "political science": "Política",
  "superheroes": "Super-heróis", "computers": "Tecnologia", "education": "Educação", "health & fitness": "Saúde",
};
const GENERO_IGNORAR = /^(general|geral|fiction in english|english fiction|literature|accessible book|protected daisy|in library|lending library|translations?|ficção brasileira)$/i;

function extrairGeneros(categorias, soConhecidos = false) {
  const saida = [];
  for (const bruto of categorias || []) {
    for (const parte of String(bruto).split(/\s*[\/,;]\s*/)) {
      const p = parte.trim().replace(/\.$/, "");
      if (!p || p.length > 30 || GENERO_IGNORAR.test(p)) continue;
      const traduzido = TRADUZ_GENERO[p.toLowerCase()];
      if (traduzido) saida.push(traduzido);
      else if (!soConhecidos && /[áéíóúãõçê]|^[A-ZÁÉÍÓÚ][a-záéíóúãõç]+( [a-záéíóúãõç]+)*$/.test(p)) saida.push(p);
    }
  }
  return valoresUnicos(saida).slice(0, 4);
}

// Converte a resposta da BrasilAPI para o nosso formato
function deBrasilAPI(d) {
  return {
    titulo: [d.title, d.subtitle].filter(Boolean).join(": "),
    autor: (d.authors || []).join(", "),
    editora: d.publisher || "",
    ano: d.year || null,
    paginas: d.page_count || null,
    isbn: d.isbn || "",
    capa: capaSegura(d.cover_url),
    sinopse: d.synopsis || "",
    categorias: (d.subjects || []).join(" "),
    generos: extrairGeneros(d.subjects),
    fonte: "BrasilAPI (" + (d.provider || "CBL") + ")",
  };
}

// Converte um item do Google Books para o nosso formato
function deGoogle(item) {
  const v = item.volumeInfo || {};
  const ids = v.industryIdentifiers || [];
  const isbn = (ids.find(i => i.type === "ISBN_13") || ids.find(i => i.type === "ISBN_10") || {}).identifier || "";
  return {
    titulo: [v.title, v.subtitle].filter(Boolean).join(": "),
    autor: (v.authors || []).join(", "),
    editora: v.publisher || "",
    ano: parseInt(v.publishedDate) || null,          // "2015-03-10" → 2015
    paginas: v.pageCount || null,
    isbn,
    capa: capaSegura(v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)),
    sinopse: v.description || "",
    categorias: (v.categories || []).join(" "),
    generos: extrairGeneros(v.categories),
    fonte: "Google Books",
  };
}

/* ---- CAPAS ----
   A BrasilAPI muitas vezes não traz capa. Então procuramos em mais 2 lugares:
   1. Google Books (procurando pelo ISBN)
   2. Open Library Covers — uma URL de imagem pronta para cada ISBN.
      Com "?default=false" ela dá erro 404 se não tiver capa. */

// Carrega a imagem "escondida" só para ver se ela existe
function imagemExiste(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 8000);
    img.onload  = () => { clearTimeout(timer); resolve(img.naturalWidth > 10); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = url;
  });
}

function nomeFonteCapa(url) {
  return /amazon/.test(url) ? "Amazon" : /openlibrary/.test(url) ? "Open Library" : "Google Books";
}

async function acharCapa(isbn) {
  if (!isbn) return "";
  try {
    const dados = await consultarGoogle(`q=isbn:${isbn}`);
    const comCapa = (dados.items || []).map(deGoogle).find(r => r.capa);
    if (comCapa) return comCapa.capa;
  } catch {}
  const openLibrary = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
  if (await imagemExiste(openLibrary)) return openLibrary;
  // Amazon: a imagem pelo ISBN de 10 dígitos. Quando não tem capa, ela devolve
  // uma imagem de 1×1 pixel, que o imagemExiste() já descarta.
  const isbn10 = isbn.length === 13 ? isbn13para10(isbn) : isbn;
  if (isbn10) {
    const amazon = `https://images-na.ssl-images-amazon.com/images/P/${isbn10}.01.LZZZZZZZ.jpg`;
    if (await imagemExiste(amazon)) return amazon;
  }
  return "";
}

/* ---- Conversão entre ISBN-10 e ISBN-13 ----
   Muitos livros estão cadastrados só com um dos dois formatos.
   ISBN-13 = "978" + 9 dígitos do ISBN-10 + novo dígito verificador. */
function isbn13para10(isbn) {
  if (isbn.length !== 13 || !isbn.startsWith("978")) return null;
  const nove = isbn.slice(3, 12);
  let soma = 0;
  for (let n = 0; n < 9; n++) soma += Number(nove[n]) * (10 - n);
  const dv = (11 - (soma % 11)) % 11;
  return nove + (dv === 10 ? "X" : dv);
}
function isbn10para13(isbn) {
  if (isbn.length !== 10) return null;
  const doze = "978" + isbn.slice(0, 9);
  let soma = 0;
  for (let n = 0; n < 12; n++) soma += Number(doze[n]) * (n % 2 ? 3 : 1);
  return doze + ((10 - (soma % 10)) % 10);
}

// Converte a resposta da Open Library para o nosso formato
function deOpenLibrary(d, isbn) {
  return {
    titulo: [d.title, d.subtitle].filter(Boolean).join(": "),
    autor: (d.authors || []).map(a => a.name).join(", "),
    editora: (d.publishers || []).map(p => p.name).join(", "),
    ano: parseInt((d.publish_date || "").match(/\d{4}/)) || null,
    paginas: d.number_of_pages || null,
    isbn,
    capa: capaSegura(d.cover && (d.cover.large || d.cover.medium)),
    sinopse: "",
    categorias: (d.subjects || []).map(x => x.name).join(" "),
    generos: extrairGeneros((d.subjects || []).map(x => x.name), true),   // Open Library: só os conhecidos
    fonte: "Open Library",
  };
}

/* Busca por ISBN em TODAS as fontes ao mesmo tempo e JUNTA os resultados.
   - Promise.allSettled dispara todas as buscas juntas e espera todas
     terminarem (mesmo as que derem erro) — bem mais rápido que uma por uma.
   - A primeira fonte da lista que tiver o livro vira a "base";
     as seguintes só preenchem os campos que ficaram vazios.
   - r.fontes guarda de onde veio cada campo: { ano: "Google Books", ... } */
const CAMPOS_JUNTAR = ["titulo", "autor", "editora", "ano", "paginas", "capa", "sinopse", "categorias", "generos"];
// vazio: null, "", 0 ou lista sem nada
const vazio = (v) => !v || (Array.isArray(v) && v.length === 0);

function juntarResultados(lista) {
  const base = { ...lista[0], fontes: {} };
  for (const c of CAMPOS_JUNTAR) if (!vazio(base[c])) base.fontes[c] = lista[0].fonte;
  for (const r of lista.slice(1)) {
    for (const c of CAMPOS_JUNTAR) {
      if (vazio(base[c]) && !vazio(r[c])) { base[c] = r[c]; base.fontes[c] = r.fonte; }
    }
  }
  // nome da fonte: todas as que contribuíram, sem repetir ("BrasilAPI (cbl) + Google Books")
  base.fonte = [...new Set(Object.values(base.fontes))].join(" + ");
  return base;
}

async function buscarPorISBN(isbn) {
  const isbn13 = isbn.length === 13 ? isbn : isbn10para13(isbn);
  const isbn10 = isbn.length === 10 ? isbn : isbn13para10(isbn);

  const google = async (consulta) => {
    const dados = await consultarGoogle(`q=${encodeURIComponent(consulta)}`);
    return (dados.items || []).map(deGoogle);
  };
  const brasil = async (provedor) => {
    const url = "https://brasilapi.com.br/api/isbn/v1/" + isbn + (provedor ? "?providers=" + provedor : "");
    return [deBrasilAPI(await buscarJSON(url))];
  };

  // ordem = prioridade (a primeira com resultado é a base)
  const fontes = [
    () => brasil("cbl"),                  // Câmara Brasileira do Livro
    () => brasil("mercado-editorial"),    // costuma ter páginas, ano e sinopse
    () => brasil(""),                     // BrasilAPI escolhendo sozinha
    () => google("isbn:" + isbn13),
    () => isbn10 ? google("isbn:" + isbn10) : [],
    async () => {
      const chave = "ISBN:" + (isbn13 || isbn);
      const dados = await buscarJSON(`https://openlibrary.org/api/books?bibkeys=${chave}&jscmd=data&format=json`);
      return dados[chave] ? [deOpenLibrary(dados[chave], isbn13 || isbn)] : [];
    },
  ];

  const respostas = await Promise.allSettled(fontes.map(fonte => fonte()));
  let achados = respostas
    .filter(r => r.status === "fulfilled")              // ignora as que deram erro
    .map(r => (r.value || []).find(x => x.titulo))       // primeiro resultado de cada fonte
    .filter(Boolean);

  // nada? último recurso: procura o número como texto comum
  if (achados.length === 0) {
    try {
      achados = (await google(isbn13 || isbn)).filter(r => r.isbn === isbn13 || r.isbn === isbn10).slice(0, 1);
    } catch {}
  }
  if (achados.length === 0) return [];

  const r = juntarResultados(achados);
  r.isbn = isbn13 || r.isbn || isbn;                     // guardamos sempre o de 13 dígitos
  if (!r.capa) {
    r.capa = await acharCapa(isbn13 || isbn);
    if (r.capa) r.fontes.capa = nomeFonteCapa(r.capa);
  }
  return [r];
}

async function buscarPorTexto(texto) {
  const parametros = new URLSearchParams({
    q: texto,
    langRestrict: "pt",   // só livros em português
    country: "BR",
    printType: "books",
    maxResults: "12",
  });
  const dados = await consultarGoogle(parametros);
  return (dados.items || []).map(deGoogle);
}

// Tenta adivinhar o tipo pelo título/categorias/editora
function adivinharTipo(r) {
  const tudo = `${r.titulo} ${r.categorias} ${r.editora}`.toLowerCase();
  if (/mang[aá]|jbc|newpop|panini mang/.test(tudo)) return "manga";
  if (/comic|quadrinho|graphic novel|hq\b|gibi/.test(tudo)) return "hq";
  if (/revista|magazine/.test(tudo)) return "revista";
  return "livro";
}

// "One Piece - Vol. 12" → { serie: "One Piece", volume: 12 }
// Se o nome da série que veio da internet parece com uma coleção que você já tem
// (ex.: "Coleção Carl Barks Definitiva" ≈ "Coleção Carl Barks"), usa o SEU nome.
function colecaoParecida(serie) {
  if (!serie) return null;
  return calcularSeries().find(s => parecidas({ nome: serie }, s)) || null;
}

function separarVolume(titulo) {
  titulo = String(titulo ?? "");
  const m = titulo.match(/^(.*?)[\s\-–:,]*(?:vol(?:ume)?|n[º°o]|#|edi[çc][ãa]o)[\s.,:º°-]*(\d+)\b/i)
         || titulo.match(/^(.*\D)\s+(\d{1,3})$/);
  if (!m) return null;
  // número solto no fim só vale como volume até 199 ("Fahrenheit 451" não é o volume 451)
  if (!/vol|n[º°o]|#|edi/i.test(titulo.slice(m[1].length)) && Number(m[2]) > 199) return null;
  // tira sobras do fim do nome: "A Saga do Batman vol," → "A Saga do Batman"
  const serie = m[1].replace(/[\s\-–:,.]*(?:vol(?:ume)?|n[º°o]|#|edi[çc][ãa]o)?[\s\-–:,.]*$/i, "").trim();
  return serie ? { serie, volume: Number(m[2]) } : null;
}

// Preenche o formulário com um resultado escolhido
function preencher(r) {
  const d = form.elements;
  // coloca o valor no campo e marca como "online" (azul)
  // fonte de cada campo (quando a busca juntou várias fontes)
  const fonteDe = (c) => (r.fontes && r.fontes[c]) || r.fonte;
  const por = (campo, valor, origemCampo = campo) => { d[campo].value = valor; marcarOnline(campo, fonteDe(origemCampo)); };
  const vol = separarVolume(r.titulo);
  limparOrigem();
  fonteAtual = r.fonte;
  por("titulo", r.titulo);
  por("tipo", adivinharTipo(r), "titulo");
  if (colecaoFixa) {
    // aberto pelo "+" de um volume da coleção: série e volume continuam os da coleção
    d.serie.value = colecaoFixa.serie;
    d.volume.value = colecaoFixa.volume ?? "";
  } else if (vol) {
    const existente = colecaoParecida(vol.serie);
    por("serie", existente ? existente.nome : vol.serie, "titulo");
    por("volume", vol.volume, "titulo");
    if (existente && existente.total && !d.totalSerie.value) d.totalSerie.value = existente.total;
  }
  if (r.autor) por("autor", r.autor);
  if (r.editora) por("editora", r.editora);
  if (r.ano) por("ano", r.ano);
  if (r.paginas) por("paginas", r.paginas);
  if (r.isbn) por("isbn", r.isbn, "titulo");
  if (r.sinopse && !d.obs.value) por("obs", r.sinopse.slice(0, 600), "sinopse");
  if ((r.generos || []).length) por("generos", r.generos.join(", "));
  if (r.capa) fontesCampos.capa = fonteDe("capa");
  if (r.capa) { capaAtual = r.capa; capaOrigem = "online"; mostrarPrevia(); }
  if (!r.editora && r.isbn) aplicarSugestaoISBN(r.isbn);
  atualizarLegenda();
  avisar("Dados preenchidos via " + r.fonte + ". Confira antes de salvar!");
  checarDuplicado();
}

// Monta um item pronto a partir de um resultado da busca (usado no "escanear vários")
function itemDoResultado(r, status = "tenho") {
  const item = { id: novoId(), status, nota: 0, tags: [], generos: [], favorito: false, capa: "", criadoEm: Date.now() };
  const origem = {}, fontesCampo = {};
  const por = (campo, valor, de = campo) => {
    if (vazio(valor)) return;
    item[campo] = valor;
    origem[campo] = "online";
    fontesCampo[campo] = (r.fontes && r.fontes[de]) || r.fonte;
  };
  const vol = separarVolume(r.titulo);
  por("titulo", r.titulo);
  por("tipo", adivinharTipo(r), "titulo");
  if (vol) {
    const existente = colecaoParecida(vol.serie);
    por("serie", existente ? existente.nome : vol.serie, "titulo");
    por("volume", vol.volume, "titulo");
    if (existente && existente.total) item.totalSerie = existente.total;
  }
  for (const c of ["autor", "editora", "ano", "paginas", "capa", "generos"]) por(c, r[c]);
  por("isbn", r.isbn, "titulo");
  por("obs", (r.sinopse || "").slice(0, 600), "sinopse");
  return { ...item, origem, fontesCampo, fonteDados: r.fonte };
}

function mostrarResultados(lista) {
  resultadosAtuais = lista;
  $("resultadosOnline").innerHTML = lista.map((r, n) => `
    <button type="button" class="resultado" data-n="${n}">
      ${r.capa ? `<img src="${escapar(r.capa)}" alt="">` : `<div class="sem-capa"></div>`}
      <div>
        <b>${escapar(r.titulo)}</b>
        <span>${[r.autor, r.editora, r.ano].filter(Boolean).map(escapar).join(" · ")}</span>
      </div>
    </button>`).join("");
}

async function buscarOnline() {
  const termo = $("termoOnline").value.trim();
  const caixa = $("resultadosOnline");
  $("resultadosOnline").innerHTML = "";
  if (!termo) return;
  // código de REVISTA digitado (ex.: "7897653516940" ou "7897653516940 02")?
  const revista = termo.replace(/[\s-]/g, " ").match(/^(\d{13})(?: (\d{2}|\d{5}))?$/);
  if (revista && !/^97[89]/.test(revista[1]) && ean13Valido(revista[1])) {
    abrirFormularioRevista(revista[1], numeroEdicao(revista[2]) || (Number(form.elements.volume.value) || null));
    return;
  }
  const minhaBusca = ++numeroBusca;
  const botao = $("btnBuscarOnline");
  botao.disabled = true;               // evita clicar duas vezes
  caixa.innerHTML = "<p>Buscando…</p>";
  try {
    const isbn = comoISBN(termo);
    const lista = isbn ? await buscarPorISBN(isbn) : await buscarPorTexto(termo);

    // Enquanto esperávamos, o usuário fechou a janela ou fez outra busca?
    // Então esta resposta está velha: ignoramos.
    if (minhaBusca !== numeroBusca || !$("janela").open) return;

    if (lista.length === 0 && isbn) {
      // Nenhuma base tem esse ISBN: já deixamos o número no formulário
      // e oferecemos atalhos para achar os dados e preencher à mão.
      form.elements.isbn.value = isbn;
      const q = encodeURIComponent(isbn);
      const sugestao = aplicarSugestaoISBN(isbn);   // editora pelo começo do ISBN (18-colecoes-extra.js)
      caixa.innerHTML = `
        <p>Não achei o ISBN <b>${isbn}</b> nas bases gratuitas (BrasilAPI, Google Books e Open Library).
        Já coloquei o número no campo ISBN. Veja os dados e preencha o resto:</p>
        <p>
          <a href="https://www.amazon.com.br/s?k=${q}" target="_blank" rel="noopener">Amazon ↗</a> ·
          <a href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">Google ↗</a> ·
          <a href="https://www.skoob.com.br/livro/lista/busca:${q}/" target="_blank" rel="noopener">Skoob ↗</a>
        </p>${sugestao}<p class="dica" id="capaSoAmazon"></p>`;
      // a capa de uma busca anterior não vale para este ISBN
      if (capaOrigem === "online") { capaAtual = ""; capaOrigem = ""; mostrarPrevia(); }
      // mesmo sem os dados, a capa às vezes existe (Amazon, Open Library…)
      if (!capaAtual) acharCapa(isbn).then(capa => {
        if (!capa || minhaBusca !== numeroBusca || !$("janela").open || capaAtual) return;
        capaAtual = capa;
        capaOrigem = "online";
        mostrarPrevia();
        const aviso = $("capaSoAmazon");
        if (aviso) aviso.textContent = `🖼️ Achei a capa (${nomeFonteCapa(capa)}). Confira se é a edição certa.`;
      });
    } else if (lista.length === 0) {
      caixa.innerHTML = "<p>Nada encontrado. Tente outras palavras, ou só o título principal.</p>";
    } else if (isbn && lista.length === 1) {
      caixa.innerHTML = "";
      preencher(lista[0]);   // ISBN é exato: preenche direto (a legenda azul avisa)
    } else {
      mostrarResultados(lista);   // título: o usuário escolhe
    }
  } catch (erro) {
    console.warn("Busca online:", erro);
    if (minhaBusca !== numeroBusca) return;
    caixa.innerHTML = "<p>Não consegui buscar agora. Verifique sua internet e tente de novo.</p>";
  }
}

// libera o botão quando a busca termina (com sucesso ou erro)
async function buscarOnlineComBotao() {
  try { await buscarOnline(); }
  finally { $("btnBuscarOnline").disabled = false; }
}

$("btnBuscarOnline").addEventListener("click", buscarOnlineComBotao);
// ao fechar a janela (Salvar, Cancelar ou Esc), a busca é zerada
$("janela").addEventListener("close", limparBusca);
// apagou o texto da busca? some a mensagem antiga
$("termoOnline").addEventListener("input", (e) => {
  if (!e.target.value.trim()) $("resultadosOnline").innerHTML = "";
});
$("termoOnline").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();                       // não envia o formulário
    if (!$("btnBuscarOnline").disabled) buscarOnlineComBotao();
  }
});
$("resultadosOnline").addEventListener("click", (e) => {
  const botao = e.target.closest(".resultado");
  if (!botao) return;
  preencher(resultadosAtuais[botao.dataset.n]);
  $("resultadosOnline").innerHTML = "";
});
