/* -----------------------------------------------------------------
   PARTE V — RETROSPECTIVA DO ANO
   Desenha uma imagem (1080 × 1920, formato de stories) com o resumo da
   sua estante no ano, usando <canvas>. Dá para baixar ou compartilhar.
   Botões: "✨ Retrospectiva" na página inicial e na aba Números.
------------------------------------------------------------------ */
function dadosRetrospectiva(ano) {
  const doAno = (ms) => ms > 1e12 && new Date(ms).getFullYear() === ano;
  const entraram = itens.filter(i => doAno(i.criadoEm));
  const lidos = itens.filter(i => i.status === "lido" && (i.dataLeitura || "").startsWith(String(ano)));
  const series = calcularSeries();
  const maior = [...series].sort((a, b) => b.itens.length - a.itens.length)[0];
  const completas = series.filter(s => s.total > 0 && !s.faltam.length && s.itens.some(i => i.totalSerie));
  const comprasAno = itens.filter(i => i.preco > 0 && (i.dataCompra ? i.dataCompra.startsWith(String(ano)) : doAno(i.criadoEm)));
  const editora = contar(itens.map(i => (i.editora || "").trim()))[0];
  const autor = contar(itens.flatMap(i => (i.autor || "").split(",").map(a => a.trim())))[0];
  const antigo = itens.filter(i => i.ano > 1800).sort((a, b) => a.ano - b.ano)[0];
  return {
    ano, total: itens.length, entraram: entraram.length,
    porTipo: Object.entries(TIPOS).map(([t, nome]) => [nome, itens.filter(i => i.tipo === t).length]).filter(p => p[1]),
    series: series.length, completas: completas.length, maior,
    paginas: itens.reduce((s, i) => s + (Number(i.paginas) || 0), 0),
    lidos: lidos.length, paginasLidas: lidos.reduce((s, i) => s + (Number(i.paginas) || 0), 0),
    gasto: comprasAno.reduce((s, i) => s + Number(i.preco), 0),
    editora, autor, antigo,
    especiais: itens.filter(i => (i.especial || []).length).length,
  };
}

// Escreve um texto que cabe na largura (diminui a fonte se precisar)
function textoQueCabe(ctx, texto, x, y, largura, tamanho, peso = 700, min = 28) {
  let t = tamanho;
  do { ctx.font = `${peso} ${t}px Inter, system-ui, sans-serif`; t -= 2; } while (ctx.measureText(texto).width > largura && t > min);
  if (ctx.measureText(texto).width > largura) {
    while (texto.length > 3 && ctx.measureText(texto + "…").width > largura) texto = texto.slice(0, -1);
    texto += "…";
  }
  ctx.fillText(texto, x, y);
}

async function desenharRetrospectiva(ano) {
  const d = dadosRetrospectiva(ano);
  try { await document.fonts.load("700 80px Inter"); await document.fonts.load("400 40px Inter"); } catch {}
  const W = 1080, H = 1920, M = 90;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");

  // fundo
  const fundo = ctx.createLinearGradient(0, 0, W, H);
  fundo.addColorStop(0, "#17132e"); fundo.addColorStop(0.55, "#2b2366"); fundo.addColorStop(1, "#534ab7");
  ctx.fillStyle = fundo; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.beginPath(); ctx.arc(W - 60, 260, 300, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(80, H - 220, 220, 0, Math.PI * 2); ctx.fill();

  const branco = "#ffffff", suave = "rgba(255,255,255,0.72)", destaque = "#ffd23f";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = suave; ctx.font = "600 34px Inter, system-ui, sans-serif";
  ctx.fillText("MINHA ESTANTE · RETROSPECTIVA", M, 150);
  ctx.fillStyle = destaque; ctx.font = "800 190px Inter, system-ui, sans-serif";
  ctx.fillText(String(ano), M - 8, 330);

  // número principal
  const tudoEsteAno = d.entraram === d.total;
  ctx.fillStyle = branco; ctx.font = "800 150px Inter, system-ui, sans-serif";
  ctx.fillText((tudoEsteAno ? d.total : d.entraram).toLocaleString("pt-BR"), M, 520);
  ctx.fillStyle = suave; ctx.font = "500 44px Inter, system-ui, sans-serif";
  ctx.fillText(tudoEsteAno ? "itens catalogados na sua estante" : `itens novos (de ${d.total.toLocaleString("pt-BR")} no total)`, M, 585);

  // barras por tipo
  let y = 655;
  const maiorTipo = Math.max(1, ...d.porTipo.map(p => p[1]));
  for (const [nome, n] of d.porTipo) {
    ctx.fillStyle = suave; ctx.font = "500 38px Inter, system-ui, sans-serif"; ctx.fillText(nome, M, y + 36);
    ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.beginPath(); ctx.roundRect(M + 210, y + 8, 560, 34, 17); ctx.fill();
    ctx.fillStyle = destaque; ctx.beginPath(); ctx.roundRect(M + 210, y + 8, Math.max(34, 560 * n / maiorTipo), 34, 17); ctx.fill();
    ctx.fillStyle = branco; ctx.font = "700 38px Inter, system-ui, sans-serif"; ctx.fillText(n.toLocaleString("pt-BR"), M + 800, y + 38);
    y += 62;
  }

  // cartões com os destaques
  const cartoes = [];
  cartoes.push(["📚", `${d.series} coleções`, d.completas ? `${d.completas} completas` : "nenhuma completa ainda"]);
  if (d.maior) cartoes.push(["🏆", "Maior coleção", `${d.maior.nome} · ${d.maior.itens.length} volumes`]);
  if (d.paginas) cartoes.push(["📄", `${d.paginas.toLocaleString("pt-BR")} páginas`, `na estante · ${Math.round(d.paginas / 100).toLocaleString("pt-BR")} dias lendo 100 por dia`]);
  if (d.lidos) cartoes.push(["📖", `${d.lidos} lidos em ${ano}`, d.paginasLidas ? `${d.paginasLidas.toLocaleString("pt-BR")} páginas lidas` : ""]);
  if (d.editora && d.editora[0]) cartoes.push(["🏢", "Editora favorita", `${d.editora[0]} · ${d.editora[1]} itens`]);
  if (d.autor && d.autor[0]) cartoes.push(["✍️", "Autor mais presente", `${d.autor[0]} · ${d.autor[1]} itens`]);
  if (d.gasto) cartoes.push(["💰", reais.format(d.gasto), `investidos em ${ano}`]);
  if (d.especiais) cartoes.push(["⭐", `${d.especiais} edições especiais`, "variantes, autografados, limitadas…"]);
  if (d.antigo) cartoes.push(["🕰️", `O mais antigo: ${d.antigo.ano}`, d.antigo.titulo]);

  y += 34;
  const alturaCartao = 120, espaco = 16;
  const cabem = Math.floor((H - 150 - y) / (alturaCartao + espaco));
  for (const [icone, titulo, sub] of cartoes.slice(0, cabem)) {
    ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.beginPath(); ctx.roundRect(M, y, W - 2 * M, alturaCartao, 28); ctx.fill();
    ctx.font = "60px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif"; ctx.fillStyle = branco;
    ctx.fillText(icone, M + 30, y + 82);
    ctx.fillStyle = branco; textoQueCabe(ctx, titulo, M + 130, y + 56, W - 2 * M - 160, 44, 700, 30);
    if (sub) { ctx.fillStyle = suave; textoQueCabe(ctx, sub, M + 130, y + 99, W - 2 * M - 160, 32, 400, 24); }
    y += alturaCartao + espaco;
  }

  ctx.fillStyle = suave; ctx.font = "500 32px Inter, system-ui, sans-serif";
  ctx.fillText("feito com Minha Estante", M, H - 90);
  return c;
}

let imagemRetro = null;
async function abrirRetrospectiva() {
  const ano = new Date().getFullYear();
  $("retroImagem").removeAttribute("src");
  $("retroStatus").textContent = "Montando sua retrospectiva…";
  $("retro").showModal();
  const canvas = await desenharRetrospectiva(ano);
  imagemRetro = await new Promise(r => canvas.toBlob(r, "image/png"));
  $("retroImagem").src = URL.createObjectURL(imagemRetro);
  $("retroStatus").textContent = "";
  const arquivo = new File([imagemRetro], `retrospectiva-${ano}.png`, { type: "image/png" });
  $("retroCompartilhar").hidden = !(navigator.canShare && navigator.canShare({ files: [arquivo] }));
}

document.addEventListener("click", (e) => {
  if (e.target.closest('[data-retro="abrir"]')) abrirRetrospectiva();
});
$("retroBaixar").addEventListener("click", () => {
  if (imagemRetro) baixar(imagemRetro, `retrospectiva-${new Date().getFullYear()}.png`, "image/png");
});
$("retroCompartilhar").addEventListener("click", async () => {
  if (!imagemRetro) return;
  const arquivo = new File([imagemRetro], `retrospectiva-${new Date().getFullYear()}.png`, { type: "image/png" });
  try { await navigator.share({ files: [arquivo], title: "Minha estante" }); } catch {}
});
$("retroFechar").addEventListener("click", () => $("retro").close());
