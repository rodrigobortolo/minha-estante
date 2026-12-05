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
  ["titulo", "Título"], ["tipo", "Tipo"], ["status", "Status"], ["serie", "Série"],
  ["volume", "Volume"], ["totalSerie", "Total da série"], ["autor", "Autor"], ["editora", "Editora"],
  ["ano", "Ano"], ["paginas", "Páginas"], ["isbn", "ISBN"], ["nota", "Nota"], ["preco", "Preço"],
  ["dataLeitura", "Lido em"], ["favorito", "Favorito"], ["generos", "Gêneros"], ["tags", "Tags"], ["obs", "Observações"],
];
const NOMES_STATUS = { tenho: "Tenho", lendo: "Lendo", lido: "Lido", desejo: "Lista de desejos" };

function valorCSV(i, campo) {
  const v = i[campo];
  if (v === null || v === undefined || v === "") return "";
  if (campo === "tipo") return TIPOS[v] || v;
  if (campo === "status") return NOMES_STATUS[v] || v;
  if (campo === "favorito") return v ? "sim" : "";
  if (campo === "tags" || campo === "generos") return (v || []).join(", ");
  if (campo === "preco") return Number(v).toFixed(2).replace(".", ",");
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
  baixar(gerarCSV(exemplo), "modelo-minha-estante.csv", "text/csv;charset=utf-8");
  avisar("Modelo baixado: preencha uma linha por item e use Importar.");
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
  titulo: ["titulo", "title", "nome", "obra"], tipo: ["tipo", "type", "formato"],
  status: ["status", "situacao", "estado"], serie: ["serie", "colecao", "series", "seriecolecao"],
  volume: ["volume", "vol", "numero", "n", "edicao"], totalSerie: ["totaldaserie", "totalserie", "totalvolumes", "totaldevolumes"],
  autor: ["autor", "autores", "author", "authors", "escritor"], editora: ["editora", "publisher"],
  ano: ["ano", "year", "anodepublicacao"], paginas: ["paginas", "pages", "numerodepaginas"],
  isbn: ["isbn", "isbn13", "isbn10", "ean", "codigodebarras"], nota: ["nota", "rating", "avaliacao", "estrelas"],
  preco: ["preco", "precopago", "valor", "price"], dataLeitura: ["lidoem", "dataleitura", "datadeleitura", "lido", "dataread"],
  favorito: ["favorito", "fav", "favorite"], tags: ["tags", "etiquetas", "marcadores"],
  generos: ["generos", "genero", "genre", "genres", "categoria", "categorias"],
  obs: ["observacoes", "obs", "notas", "sinopse", "descricao", "comentarios"],
};

// converte o texto de uma célula para o valor certo de cada campo
function converterCSV(campo, v) {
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
           : /desejo|lista|quero|wish/.test(n) ? "desejo" : "tenho";
    case "volume": case "totalSerie": case "ano": case "paginas": return numero(v) ? Math.round(numero(v)) : null;
    case "preco": return numero(v);
    case "nota": {
      const estrelas = (v.match(/★/g) || []).length;
      const nota = estrelas || Math.round(numero(v) || 0);
      return Math.max(0, Math.min(5, nota)) || null;
    }
    case "dataLeitura": {
      const br = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
      return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
    }
    case "favorito": return /^(sim|s|x|1|true|yes|y)$/.test(n) || v.includes("♥");
    case "tags": case "generos": return v.split(/[,|]/).map(t => t.trim()).filter(Boolean);
    case "isbn": return v.replace(/[^0-9Xx]/g, "").toUpperCase() || null;
    default: return v;
  }
}

async function importarCSV(texto) {
  const linhas = lerCSV(texto);
  if (linhas.length < 2) return avisar("A planilha está vazia ou sem cabeçalho.");

  // descobre qual coluna é qual campo
  const mapa = linhas[0].map(titulo => {
    const t = normalizar(titulo);
    return Object.keys(SINONIMOS_CSV).find(campo => SINONIMOS_CSV[campo].includes(t)) || null;
  });
  if (!mapa.includes("titulo")) return avisar('Não achei a coluna "Título" na planilha. Baixe o modelo no menu 💾 Dados.');

  const novos = [];
  let repetidos = 0, semTitulo = 0;
  const jaExiste = (it) => [...itens, ...novos].some(x =>
    (it.isbn && isbnPadrao(x.isbn) === isbnPadrao(it.isbn)) ||
    (normalizar(x.titulo) === normalizar(it.titulo) && (x.volume || 0) === (it.volume || 0)));

  linhas.slice(1).forEach((celulas, n) => {
    const item = { id: novoId(), tipo: "livro", status: "tenho", nota: 0, capa: "", tags: [], generos: [], criadoEm: Date.now() + n, origem: {} };
    mapa.forEach((campo, col) => {
      if (!campo) return;
      const valor = converterCSV(campo, celulas[col]);
      if (valor !== null && valor !== "" && !(Array.isArray(valor) && !valor.length)) {
        item[campo] = valor;
        item.origem[campo] = "manual";
      }
    });
    if (!item.titulo) { semTitulo++; return; }
    if (isbnPadrao(item.isbn).length === 13) item.isbn = isbnPadrao(item.isbn);
    if (jaExiste(item)) { repetidos++; return; }
    novos.push(item);
  });

  for (const item of novos) await bd.salvar(item);
  await recarregar();
  const partes = [`${novos.length} importados`];
  if (repetidos) partes.push(`${repetidos} já existiam`);
  if (semTitulo) partes.push(`${semTitulo} sem título`);
  avisar(`Planilha: ${partes.join(", ")}.`, novos.length ? {
    texto: "Desfazer",
    acao: async () => {
      for (const item of novos) await bd.apagar(item.id);
      await recarregar();
      avisar("Importação desfeita.");
    },
  } : undefined);
}
