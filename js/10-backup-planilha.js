/* -----------------------------------------------------------------
   PARTE F — BACKUP (exportar e importar JSON)
------------------------------------------------------------------ */
// Faz o navegador baixar um texto como arquivo
function baixar(conteudo, nome, tipo) {
  const blob = new Blob([conteudo], { type: tipo });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const fecharMenu = () => { $("menuDados").open = false; };

$("btnExportar").addEventListener("click", () => {
  fecharMenu();
  const json = JSON.stringify({ versao: 1, exportadoEm: new Date().toISOString(), itens }, null, 2);
  baixar(json, `minha-estante-${hojeISO()}.json`, "application/json");
  gravarPref("ultimo-backup", Date.now());     // para o lembrete de backup
  desenhar();
  avisar(`Backup com ${itens.length} itens exportado.`);
});

$("btnImportar").addEventListener("click", () => { fecharMenu(); $("arquivoImportar").click(); });

$("arquivoImportar").addEventListener("change", async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  // Excel (.xlsx)? É um arquivo "zip", que começa com as letras PK
  const inicio = new Uint8Array(await arquivo.slice(0, 2).arrayBuffer());
  if (/\.xlsx$/i.test(arquivo.name) || (inicio[0] === 0x50 && inicio[1] === 0x4b)) {
    await importarExcel(arquivo);
    e.target.value = "";
    return;
  }
  const texto = await arquivo.text();
  // planilha (.csv) ou backup (.json)?
  if (/\.(csv|txt)$/i.test(arquivo.name) || !/^\s*[\[{]/.test(texto)) {
    await importarCSV(texto);
    e.target.value = "";
    return;
  }
  try {
    const dados = JSON.parse(texto);
    const lista = Array.isArray(dados) ? dados : dados.itens;
    if (!Array.isArray(lista)) throw new Error("formato inválido");
    let qtd = 0;
    for (const item of lista) {
      if (item && item.id && item.titulo && TIPOS[item.tipo]) {
        item.capa = capaSegura(item.capa);   // segurança: só imagens válidas
        // o backup entra no perfil aberto; se o mesmo item já existe em OUTRO perfil, vira uma cópia (não tira de lá)
        delete item.perfil;
        if ((perfilDoItem.get(item.id) || perfilAtual) !== perfilAtual) item.id = novoId();
        await bd.salvar(item);   // mesmo id = atualiza; id novo = adiciona
        qtd++;
      }
    }
    avisar(`${qtd} itens importados.`);
    recarregar();
  } catch {
    avisar("Arquivo inválido. Use um backup exportado por este catálogo.");
  }
  e.target.value = "";
});

/* -----------------------------------------------------------------
   PARTE F2 — PLANILHA (CSV)
   CSV = texto com uma linha por item e colunas separadas por ";".
   Usamos ";" porque o Excel em português usa vírgula nos decimais.
   O "\uFEFF" no início avisa o Excel que o texto é UTF-8 (acentos certos).
------------------------------------------------------------------ */
const COLUNAS_CSV = [
  ["id", "ID (não altere)"], ["titulo", "Título"], ["tipo", "Tipo"], ["status", "Status"], ["serie", "Série"],
  ["volume", "Volume"], ["totalSerie", "Total da série"], ["autor", "Autor"], ["editora", "Editora"],
  ["ano", "Ano"], ["paginas", "Páginas"], ["isbn", "ISBN"], ["nota", "Nota"], ["preco", "Preço"],
  ["dataLeitura", "Lido em"], ["favorito", "Favorito"], ["generos", "Gêneros"], ["tags", "Tags"], ["obs", "Observações"],
  ["dataCompra", "Data da compra"], ["lojaCompra", "Loja"], ["valorEstimado", "Valor estimado"],
  ["estado", "Estado"], ["especial", "Edição especial"], ["numeracao", "Numeração"],
  ["situacaoSerie", "Situação da coleção"], ["periodicidade", "Periodicidade"],
  ["vezesLido", "Vezes lido"], ["copias", "Cópias"], ["anotacao", "Minhas notas"], ["ganhei", "Ganhei (presente)"],
];
const NOMES_SITUACAO_SERIE = { FIXED: "Quantidade fixa", RELEASING: "Em publicação", FINISHED: "Terminada", HIATUS: "Em hiato", CANCELLED: "Cancelada" };
const NOMES_STATUS = { tenho: "Tenho", lendo: "Lendo", lido: "Lido", desejo: "Lista de desejos", naotenho: "Não tenho" };

function valorCSV(i, campo) {
  const v = i[campo];
  if (v === null || v === undefined || v === "") return "";
  if (campo === "tipo") return TIPOS[v] || v;
  if (campo === "status") return NOMES_STATUS[v] || v;
  if (campo === "favorito" || campo === "ganhei") return v ? "sim" : "";
  if (campo === "tags" || campo === "generos") return (v || []).join(", ");
  if (campo === "preco" || campo === "valorEstimado") return Number(v).toFixed(2).replace(".", ",");
  if (campo === "estado") return NOMES_ESTADO[v] || v;
  if (campo === "situacaoSerie") return NOMES_SITUACAO_SERIE[v] || v;
  if (campo === "periodicidade") return NOMES_PERIODO[v] || v;
  if (campo === "especial") return (v || []).map(e => NOMES_ESPECIAL[e] || e).join(", ");
  if (campo === "dataCompra") return new Date(v + "T12:00").toLocaleDateString("pt-BR");
  if (campo === "dataLeitura") return new Date(v + "T12:00").toLocaleDateString("pt-BR");
  // ISBN com hífen depois do 978: assim o Excel trata como texto e não estraga o número
  if (campo === "isbn") return String(v).length === 13 ? `${String(v).slice(0, 3)}-${String(v).slice(3)}` : v;
  return v;
}
// coloca aspas quando a célula tem ; " ou quebra de linha
const celula = (v) => { v = String(v); return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };

function gerarCSV(lista) {
  const linhas = [COLUNAS_CSV.map(c => c[1]).join(";")];
  for (const i of lista) linhas.push(COLUNAS_CSV.map(([campo]) => celula(valorCSV(i, campo))).join(";"));
  return "\uFEFF" + linhas.join("\r\n");
}

$("btnExportarCSV").addEventListener("click", () => {
  fecharMenu();
  baixar(gerarCSV(itens), `minha-estante-${hojeISO()}.csv`, "text/csv;charset=utf-8");
  avisar(`Planilha com ${itens.length} itens exportada. Abra no Excel ou no Google Planilhas.`);
});
$("btnModeloCSV").addEventListener("click", () => {
  fecharMenu();
  const exemplo = [{ titulo: "Exemplo: Dom Casmurro", tipo: "livro", status: "lido", autor: "Machado de Assis",
    editora: "Principis", ano: 2019, paginas: 208, isbn: "", nota: 5, dataLeitura: "", tags: ["clássico"] }];
  exportarExcel(exemplo, "modelo-minha-estante.xlsx");
});

// Lê o texto do CSV e devolve uma lista de linhas, cada uma uma lista de células.
// Lê caractere por caractere para entender aspas ("texto; com ponto e vírgula").
function lerCSV(texto) {
  texto = texto.replace(/^\uFEFF/, "");
  const cabecalho = texto.split(/\r?\n/)[0];
  // descobre o separador: o que mais aparece na primeira linha
  const sep = [";", "\t", ","].map(c => [c, cabecalho.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const linhas = [];
  let linha = [], campo = "", aspas = false;
  for (let n = 0; n < texto.length; n++) {
    const c = texto[n];
    if (aspas) {
      if (c === '"' && texto[n + 1] === '"') { campo += '"'; n++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[n + 1] === "\n") n++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter(l => l.some(x => x.trim()));
}

// nomes de coluna aceitos (já "normalizados": sem acento, minúsculas, só letras e números)
const SINONIMOS_CSV = {
  id: ["id", "idnaoaltere", "codigo", "codigointerno"],
  titulo: ["titulo", "title", "nome", "obra"], tipo: ["tipo", "type", "formato"],
  status: ["status", "situacao"], serie: ["serie", "colecao", "series", "seriecolecao"],
  volume: ["volume", "vol", "numero", "n", "edicao"], totalSerie: ["totaldaserie", "totalserie", "totalvolumes", "totaldevolumes"],
  autor: ["autor", "autores", "author", "authors", "escritor"], editora: ["editora", "publisher"],
  ano: ["ano", "year", "anodepublicacao"], paginas: ["paginas", "pages", "numerodepaginas"],
  isbn: ["isbn", "isbn13", "isbn10", "ean", "codigodebarras"], nota: ["nota", "rating", "avaliacao", "estrelas"],
  preco: ["preco", "precopago", "price"],
  dataCompra: ["datadacompra", "datacompra", "compradoem", "compra"], lojaCompra: ["loja", "lojadacompra", "ondecomprei"],
  valorEstimado: ["valorestimado", "valoratual", "valor"], estado: ["estado", "conservacao", "estadodeconservacao"],
  especial: ["edicaoespecial", "especial", "especiais"], numeracao: ["numeracao", "tiragem"],
  situacaoSerie: ["situacaodacolecao", "situacaodaserie", "situacaocolecao"], periodicidade: ["periodicidade", "frequencia"], dataLeitura: ["lidoem", "dataleitura", "datadeleitura", "lido", "dataread"],
  favorito: ["favorito", "fav", "favorite"], tags: ["tags", "etiquetas", "marcadores"],
  generos: ["generos", "genero", "genre", "genres", "categoria", "categorias"],
  obs: ["observacoes", "obs", "notas", "sinopse", "descricao", "comentarios"],
  vezesLido: ["vezeslido", "releituras", "leituras"], copias: ["copias", "quantidade", "exemplares"],
  anotacao: ["minhasnotas", "anotacao", "anotacoes", "notapessoal"],
  ganhei: ["ganhei", "ganheipresente", "presente", "ganho"],
};

// converte o texto de uma célula para o valor certo de cada campo
function converterCSV(campo, v) {
  // do Excel podem vir números e datas, não só texto
  if (v instanceof Date) {
    if (campo === "dataLeitura" || campo === "dataCompra") return v.toISOString().slice(0, 10);   // o Excel guarda datas em UTC
    v = v.toLocaleDateString("pt-BR");
  }
  if (typeof v === "number") v = String(v);
  v = (v || "").trim();
  if (!v) return null;
  const n = normalizar(v);
  const numero = (t) => {
    t = t.replace(/[^\d,.-]/g, "");
    if (t.includes(",") && t.includes(".")) t = t.replace(/\./g, "");   // 1.234,56
    return Number(t.replace(",", ".")) || null;
  };
  switch (campo) {
    case "tipo":
      return /manga/.test(n) ? "manga" : /^hq|quadrinho|comic|gibi|graphic/.test(n) ? "hq" : /revista|magazine/.test(n) ? "revista" : "livro";
    case "status":
      return /^lido|^read|^lida/.test(n) ? "lido" : /lendo|reading/.test(n) ? "lendo"
           : /nao ?tenho|falta/.test(n) ? "naotenho"
           : /desejo|lista|quero|wish/.test(n) ? "desejo" : "tenho";
    case "volume": if (/^0+$/.test(String(v).trim())) return 0;   // volume 0 existe (ex.: Jujutsu Kaisen 0)
      // segue igual aos outros números
    case "totalSerie": case "ano": case "paginas": case "vezesLido": case "copias": return numero(v) ? Math.round(numero(v)) : null;
    case "preco": case "valorEstimado": return numero(v);
    case "estado": return Object.keys(NOMES_ESTADO).find(k => normalizar(NOMES_ESTADO[k]) === n || k === n) || null;
    case "situacaoSerie": return Object.keys(NOMES_SITUACAO_SERIE).find(k => normalizar(NOMES_SITUACAO_SERIE[k]) === n || normalizar(k) === n) || null;
    case "periodicidade": return Object.keys(NOMES_PERIODO).find(k => normalizar(NOMES_PERIODO[k]) === n || k === n) || null;
    case "especial": return v.split(/[,|]/).map(t => normalizar(t.trim())).filter(Boolean)
      .map(t => Object.keys(NOMES_ESPECIAL).find(k => normalizar(NOMES_ESPECIAL[k]) === t || k === t) || null).filter(Boolean);
    case "nota": {
      const estrelas = (v.match(/★/g) || []).length;
      const nota = estrelas || Math.round(numero(v) || 0);
      return Math.max(0, Math.min(5, nota)) || null;
    }
    case "dataCompra":
    case "dataLeitura": {
      const br = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
      return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
    }
    case "favorito": return /^(sim|s|x|1|true|yes|y)$/.test(n) || v.includes("♥");
    case "ganhei": return /^(sim|s|x|1|true|yes|y)$/.test(n) || v.includes("🎁");
    case "tags": case "generos": return v.split(/[,|]/).map(t => t.trim()).filter(Boolean);
    case "isbn": return v.replace(/[^0-9Xx]/g, "").toUpperCase() || null;
    default: return v;
  }
}

async function importarCSV(texto) {
  await importarLinhas(lerCSV(texto), "Planilha");
}

/* Importa linhas de planilha (a 1ª linha é o cabeçalho). Serve para CSV e Excel.
   • Linha com ID de um item que já existe → ATUALIZA esse item com os valores da linha
     (célula vazia = apaga aquele campo, menos o título).
   • Linha sem ID (ou com ID desconhecido) → item NOVO (ignorando repetidos). */
async function importarLinhas(linhas, origemNome) {
  linhas = linhas.filter(l => l.some(c => String(c ?? "").trim()));
  if (linhas.length < 2) return avisar("A planilha está vazia ou sem cabeçalho.");

  // descobre qual coluna é qual campo
  const mapa = linhas[0].map(titulo => {
    const t = normalizar(String(titulo ?? ""));
    return Object.keys(SINONIMOS_CSV).find(campo => SINONIMOS_CSV[campo].includes(t)) || null;
  });
  // duas colunas para o mesmo campo? vale só a primeira (a outra é ignorada)
  mapa.forEach((campo, col) => { if (campo && mapa.indexOf(campo) !== col) mapa[col] = null; });
  if (!mapa.includes("titulo")) return avisar('Não achei a coluna "Título". Baixe o modelo no menu ⋯.');

  const porId = new Map(itens.map(i => [i.id, i]));
  const idsUsados = new Set();
  const novos = [], antigos = [], atualizados = [];
  let repetidos = 0, semTitulo = 0, semMudanca = 0;
  const vazioCampo = { tags: [], generos: [], especial: [], favorito: false, ganhei: false, nota: 0 };
  const jaExiste = (it) => [...itens, ...novos].some(x =>
    (it.isbn && isbnPadrao(x.isbn) === isbnPadrao(it.isbn)) ||
    (normalizar(x.titulo) === normalizar(it.titulo) && (x.volume || 0) === (it.volume || 0)));

  linhas.slice(1).forEach((celulas, n) => {
    const valores = {};
    mapa.forEach((campo, col) => {
      if (!campo) return;
      const valor = converterCSV(campo, celulas[col]);
      valores[campo] = (valor === "" || (Array.isArray(valor) && !valor.length)) ? null : valor;
    });
    if (valores.isbn && isbnPadrao(valores.isbn).length === 13) valores.isbn = isbnPadrao(valores.isbn);
    const existente = valores.id && !idsUsados.has(valores.id) ? porId.get(valores.id) : null;

    if (existente) {
      // ATUALIZAR: compara campo a campo e só grava o que mudou
      idsUsados.add(existente.id);
      const novo = { ...existente, origem: { ...(existente.origem || {}) } };
      let mudou = false;
      for (const [campo, valor] of Object.entries(valores)) {
        if (campo === "id" || (campo === "titulo" && !valor)) continue;
        // "" e vazio são a mesma coisa (não conta como mudança)
        const final = valor ?? (campo in vazioCampo ? vazioCampo[campo] : null);
        const atual = (existente[campo] === "" ? null : existente[campo]) ?? (campo in vazioCampo ? vazioCampo[campo] : null);
        if (JSON.stringify(final) === JSON.stringify(atual)) continue;
        novo[campo] = final;
        if (final === null || (Array.isArray(final) && !final.length)) delete novo.origem[campo];
        else novo.origem[campo] = "manual";
        mudou = true;
      }
      if (!mudou) { semMudanca++; return; }
      antigos.push({ ...existente });
      atualizados.push(novo);
      return;
    }

    // NOVO
    const item = { id: novoId(), tipo: "livro", status: "tenho", nota: 0, capa: "", tags: [], generos: [], criadoEm: Date.now() + n, origem: {} };
    for (const [campo, valor] of Object.entries(valores)) {
      if (campo === "id" || valor === null) continue;
      item[campo] = valor;
      item.origem[campo] = "manual";
    }
    if (!item.titulo) { semTitulo++; return; }
    if (jaExiste(item)) { repetidos++; return; }
    novos.push(item);
  });

  for (const item of [...atualizados, ...novos]) await bd.salvar(item);
  await recarregar();
  const partes = [];
  if (atualizados.length) partes.push(`${atualizados.length} ${atualizados.length === 1 ? "atualizado" : "atualizados"}`);
  partes.push(`${novos.length} ${novos.length === 1 ? "novo" : "novos"}`);
  if (semMudanca) partes.push(`${semMudanca} sem mudança`);
  if (repetidos) partes.push(`${repetidos} já existiam`);
  if (semTitulo) partes.push(`${semTitulo} sem título`);
  avisar(`${origemNome}: ${partes.join(", ")}.`, (novos.length || atualizados.length) ? {
    texto: "Desfazer",
    acao: async () => {
      for (const item of antigos) await bd.salvar(item);
      for (const item of novos) await bd.apagar(item.id);
      await recarregar();
      avisar("Importação desfeita.");
    },
  } : undefined);
}

/* -----------------------------------------------------------------
   PARTE F3 — EXCEL (.xlsx)
   Usa a biblioteca ExcelJS (js/vendor/exceljs.min.js), carregada só
   quando você exporta ou importa (ela é grande: ~950 KB).
   O arquivo leva:
   • a coluna "ID (não altere)": é ela que liga cada linha ao item certo
     quando você importa de volta;
   • listas de escolha em Tipo, Status e Favorito;
   • a 1ª linha e o título congelados, e filtros no cabeçalho;
   • uma aba "Como usar" com as instruções.
------------------------------------------------------------------ */
const LARGURAS_XLSX = { vezesLido: 8, copias: 7, anotacao: 30, situacaoSerie: 16, periodicidade: 13, dataCompra: 12, lojaCompra: 16, valorEstimado: 12, estado: 11, especial: 22, numeracao: 11, id: 14, titulo: 42, tipo: 10, status: 15, serie: 28, volume: 8, totalSerie: 9, autor: 26,
  editora: 20, ano: 7, paginas: 8, isbn: 16, nota: 6, preco: 10, dataLeitura: 12, favorito: 9, generos: 24, tags: 20, obs: 40 };

function valorExcel(i, campo) {
  const v = i[campo];
  if (v === null || v === undefined || v === "") return null;
  if (campo === "volume" && Number(v) === 0) return 0;
  if (["volume", "totalSerie", "ano", "paginas", "preco", "valorEstimado", "vezesLido", "copias"].includes(campo)) return Number(v) || null;
  if (campo === "nota") return v ? Number(v) : null;
  if (campo === "isbn") return String(v);             // texto: o Excel não estraga o número
  if (campo === "favorito" || campo === "ganhei") return v ? "sim" : null;
  return valorCSV(i, campo) || null;
}

async function exportarExcel(lista = itens, nome = `minha-estante-${hojeISO()}.xlsx`) {
  fecharMenu();
  avisar("📊 Preparando o Excel…");
  try { await carregarScript("js/vendor/exceljs.min.js"); }
  catch { return avisar("Não consegui carregar o gerador de Excel. Verifique a internet e tente de novo."); }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Minha Estante";
  const ws = wb.addWorksheet("Estante", { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
  ws.columns = COLUNAS_CSV.map(([campo, titulo]) => ({ header: titulo, key: campo, width: LARGURAS_XLSX[campo] || 12 }));

  // ordem: coleções juntas, volumes em ordem
  const ordenados = [...lista].sort((a, b) =>
    (a.serie || a.titulo).localeCompare(b.serie || b.titulo, "pt-BR") || (a.volume || 0) - (b.volume || 0));
  for (const i of ordenados) {
    ws.addRow(Object.fromEntries(COLUNAS_CSV.map(([campo]) => [campo, valorExcel(i, campo)])));
  }

  // aparência do cabeçalho
  const cab = ws.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0670B8" } };
  cab.height = 22;
  ws.getColumn("id").font = { color: { argb: "FF9B9A94" } };
  ws.getColumn("isbn").numFmt = "@";                  // ISBN sempre como texto
  ws.getColumn("preco").numFmt = '"R$" #,##0.00';
  ws.getColumn("valorEstimado").numFmt = '"R$" #,##0.00';
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUNAS_CSV.length } };

  // listas de escolha (até 300 linhas a mais, para você adicionar itens)
  const listas = {
    tipo: '"HQ,Mangá,Revista,Livro"',
    status: '"Tenho,Lendo,Lido,Lista de desejos,Não tenho"',
    favorito: '"sim,não"',
    ganhei: '"sim,não"',
    estado: '"Lacrado,Novo,Ótimo,Bom,Regular,Danificado"',
    situacaoSerie: '"Quantidade fixa,Em publicação,Terminada,Em hiato,Cancelada"',
    periodicidade: '"Mensal,Bimestral,Trimestral,Quadrimestral,Semestral,Anual,Irregular"',
  };
  const ultima = ordenados.length + 300;
  for (const [campo, formula] of Object.entries(listas)) {
    const col = ws.getColumn(campo).letter;
    for (let r = 2; r <= ultima; r++) {
      ws.getCell(`${col}${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [formula],
        showErrorMessage: true, errorTitle: "Valor inválido", error: "Escolha um valor da lista." };
    }
  }
  const colNota = ws.getColumn("nota").letter;
  for (let r = 2; r <= ultima; r++) {
    ws.getCell(`${colNota}${r}`).dataValidation = { type: "whole", operator: "between", allowBlank: true,
      formulae: [0, 5], showErrorMessage: true, error: "A nota vai de 0 a 5." };
  }

  // aba de instruções
  const ajuda = wb.addWorksheet("Como usar");
  ajuda.getColumn(1).width = 100;
  [
    "COMO EDITAR SUA ESTANTE NO EXCEL",
    "",
    "1. Altere o que quiser na aba \"Estante\": títulos, séries, volumes, editoras, status…",
    "2. NÃO altere a coluna \"ID (não altere)\". É ela que liga cada linha ao item certo.",
    "3. Para ADICIONAR itens, use linhas novas no fim, com a coluna ID vazia.",
    "4. Deixar uma célula vazia APAGA aquele dado do item (menos o título).",
    "5. Excluir uma linha aqui NÃO exclui o item da estante (exclua pelo app).",
    "6. Salve como .xlsx e, no app, use ⋯ → Importar.",
    "",
    "Tipo: HQ, Mangá, Revista ou Livro · Status: Tenho, Lendo, Lido, Lista de desejos ou Não tenho",
    "Nota: 0 a 5 · Lido em: dd/mm/aaaa · Gêneros e Tags: separados por vírgula",
  ].forEach((texto, n) => { const c = ajuda.getCell(`A${n + 1}`); c.value = texto; if (n === 0) c.font = { bold: true, size: 14 }; });

  const buffer = await wb.xlsx.writeBuffer();
  baixar(buffer, nome, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  avisar(`📊 Excel com ${lista.length} ${lista.length === 1 ? "item" : "itens"} baixado.`);
}

// Valor "puro" de uma célula do Excel (texto com formatação, link e fórmula viram texto)
function valorCelula(v) {
  if (v === null || v === undefined) return "";
  if (v instanceof Date || typeof v !== "object") return v;
  if (v.richText) return v.richText.map(t => t.text).join("");
  if ("result" in v) return v.result ?? "";
  if ("text" in v) return v.text;
  return "";
}

async function importarExcel(arquivo) {
  avisar("📊 Lendo o Excel…");
  try { await carregarScript("js/vendor/exceljs.min.js"); }
  catch { return avisar("Não consegui carregar o leitor de Excel. Verifique a internet e tente de novo."); }
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await arquivo.arrayBuffer());
    const ws = wb.getWorksheet("Estante") || wb.worksheets[0];
    const linhas = [];
    const colunas = ws.columnCount;
    ws.eachRow({ includeEmpty: false }, (row) => {
      const valores = [];
      for (let c = 1; c <= colunas; c++) valores.push(valorCelula(row.getCell(c).value));
      linhas.push(valores);
    });
    await importarLinhas(linhas, "Excel");
  } catch (erro) {
    console.warn(erro);
    avisar("Não consegui ler esse arquivo. Salve como .xlsx (Pasta de Trabalho do Excel) e tente de novo.");
  }
}

$("btnExportarXLSX").addEventListener("click", () => exportarExcel());
