/* =============================================================
   CAPAS DA PASTA img
   As imagens ficam na pasta "img" do site (vão para o GitHub junto
   com o resto). Aqui o app lê só os NOMES dos arquivos, adivinha a
   coleção e o volume de cada um e, depois que você confere, grava no
   item o endereço curto "img/arquivo.webp" (quase nada no banco).
   Volumes que você ainda não tem: a capa fica guardada na coleção
   (capasVolumes) e aparece em preto e branco.
   ============================================================= */

const PASTA_CAPAS = "img";
let gruposCapas = [];          // [{ nome, arquivos: [{ vol, arquivo, variante }], alvo }]

// "cover-Vagabond-(Nova-Edição)-12.webp" → { colecao: "Vagabond-(Nova-Edição)", vol: 12 }
function lerNomeCapa(nome) {
  const m = nome.match(/^(?:cover[-_ ]+)?(.+?)[-_ ]+(?:vol(?:ume)?\.?[-_ ]*)?(\d{1,4})([-_ ]+variant[-_ ]*\d+)?\.(webp|jpe?g|png|gif|avif)$/i);
  if (!m) return null;
  return { colecao: m[1], vol: Number(m[2]), variante: Boolean(m[3]) };
}

// palavras que não ajudam a reconhecer a coleção
const PALAVRAS_FRACAS = new Set("edicao definitiva especial deluxe nova de luxo kanzenban em gold remix final edition o a os as e do da dos das para the of".split(" "));
const palavrasDe = (t) => new Set(textoBusca(String(t).replace(/[-_]+/g, " ")).split(" ").filter(Boolean));

// candidatos: coleções e itens avulsos (sem coleção)
function alvosPossiveis() {
  const series = calcularSeries().map(s => ({ chave: "s:" + s.chave, nome: s.nome, tipo: s.tipo, serie: s }));
  const avulsos = itens.filter(i => !i.serie).map(i => ({ chave: "i:" + i.id, nome: i.titulo, tipo: i.tipo, item: i }));
  return [...series, ...avulsos];
}

function adivinharAlvo(nomeGrupo, alvos) {
  const g = palavrasDe(nomeGrupo);
  let melhor = null, nota = 0;
  for (const a of alvos) {
    const p = palavrasDe(a.nome);
    const comuns = [...g].filter(x => p.has(x));
    const fortes = comuns.filter(x => !PALAVRAS_FRACAS.has(x));
    if (!fortes.length) continue;
    let n = fortes.length * 2 + comuns.length * .5
      - .3 * [...p].filter(x => !g.has(x)).length
      - .3 * [...g].filter(x => !p.has(x) && !PALAVRAS_FRACAS.has(x)).length;
    if (textoBusca(a.nome) === textoBusca(nomeGrupo.replace(/[-_]+/g, " "))) n += 5;
    if (a.tipo === "manga") n += .5;
    if (a.serie) n += .2;
    if (n > nota) { nota = n; melhor = a; }
  }
  return nota >= 1.5 ? melhor : null;
}

function montarGrupos(arquivos) {
  const alvos = alvosPossiveis();
  const mapa = new Map();
  const ignorados = [];
  for (const f of arquivos) {
    const partes = (f.webkitRelativePath || f.name).split("/");
    const nome = partes.pop();
    const lido = lerNomeCapa(nome);
    if (!lido) { ignorados.push(nome); continue; }
    if (!mapa.has(lido.colecao)) mapa.set(lido.colecao, { nome: lido.colecao, arquivos: [] });
    mapa.get(lido.colecao).arquivos.push({ vol: lido.vol, arquivo: nome, variante: lido.variante });
  }
  gruposCapas = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  for (const g of gruposCapas) {
    g.arquivos.sort((a, b) => a.vol - b.vol || a.variante - b.variante);
    g.alvo = adivinharAlvo(g.nome, alvos)?.chave || "";
    g.usar = Boolean(g.alvo);
  }
  return { alvos, ignorados };
}

const enderecoCapa = (arquivo) => `${PASTA_CAPAS}/${encodeURIComponent(arquivo)}`;

// o que vai mudar para um grupo, com o alvo escolhido
function planoDoGrupo(g, alvos, trocar) {
  const alvo = alvos.find(a => a.chave === g.alvo);
  const r = { itens: [], faltando: {}, jaTem: 0, semPar: 0, variantes: 0 };
  if (!alvo) return r;
  for (const a of g.arquivos) {
    if (a.variante) { r.variantes++; continue; }
    const url = enderecoCapa(a.arquivo);
    if (alvo.item) {                                   // item avulso: usa a imagem nº 1 (ou a única)
      if (a.vol === 1 || g.arquivos.length === 1) {
        if (alvo.item.capa && !trocar) r.jaTem++;
        else if (alvo.item.capa !== url) r.itens.push([alvo.item, url]);
      }
      continue;
    }
    const doVol = alvo.serie.itens.filter(i => i.volume === a.vol);
    if (doVol.length) {
      for (const i of doVol) {
        if (i.capa && !trocar) r.jaTem++;
        else if (i.capa !== url) r.itens.push([i, url]);
      }
    } else if (a.vol <= Math.max(alvo.serie.total, a.vol)) {
      r.faltando[a.vol] = url;                         // volume que você ainda não tem
    } else r.semPar++;
  }
  return r;
}

function desenharCapasPasta(alvos) {
  const trocar = $("cpTrocar").checked;
  const opcoes = (sel) => `<option value="">(não usar)</option>` +
    alvos.filter(a => a.serie).map(a => `<option value="${escapar(a.chave)}" ${a.chave === sel ? "selected" : ""}>${escapar(a.nome)}</option>`).join("") +
    `<optgroup label="Itens sem coleção">` +
    alvos.filter(a => a.item).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .map(a => `<option value="${escapar(a.chave)}" ${a.chave === sel ? "selected" : ""}>📘 ${escapar(a.nome)}</option>`).join("") + `</optgroup>`;
  let total = 0, totalFalt = 0;
  const linhas = gruposCapas.map((g, k) => {
    const p = planoDoGrupo(g, alvos, trocar);
    const nFalt = Object.keys(p.faltando).length;
    if (g.usar) { total += p.itens.length; totalFalt += nFalt; }
    const partes = [
      p.itens.length && `${p.itens.length} ${p.itens.length === 1 ? "capa" : "capas"}`,
      nFalt && `${nFalt} para volumes que faltam`,
      p.jaTem && `${p.jaTem} já com capa (mantidas)`,
      p.variantes && `${p.variantes} variante${p.variantes > 1 ? "s" : ""} (ignorada${p.variantes > 1 ? "s" : ""})`,
    ].filter(Boolean);
    return `
      <tr class="${g.usar ? "" : "cp-off"}">
        <td><input type="checkbox" data-cp-usar="${k}" ${g.usar ? "checked" : ""} aria-label="Usar ${escapar(g.nome)}"></td>
        <td><b>${escapar(g.nome.replace(/-/g, " "))}</b><br><small>${g.arquivos.length} ${g.arquivos.length === 1 ? "imagem" : "imagens"}</small></td>
        <td><select data-cp-alvo="${k}" aria-label="Coleção de ${escapar(g.nome)}">${opcoes(g.alvo)}</select>
          ${!g.alvo ? `<br><small class="cp-aviso">não reconheci: escolha a coleção</small>` : ""}</td>
        <td class="cp-plano">${g.alvo ? (partes.join(" · ") || "nada a mudar") : "—"}</td>
      </tr>`;
  }).join("");
  $("cpLista").innerHTML = `
    <p><b>${gruposCapas.length}</b> coleções encontradas na pasta. Confira se cada uma foi ligada à coleção certa:</p>
    <div class="cp-tabela"><table>
      <thead><tr><th></th><th>Na pasta</th><th>Na sua estante</th><th>O que muda</th></tr></thead>
      <tbody>${linhas}</tbody></table></div>
    <p class="cp-total">Ao aplicar: <b>${total}</b> capas em volumes cadastrados e <b>${totalFalt}</b> em volumes que faltam (ficam em preto e branco).</p>`;
  $("cpTrocarRotulo").hidden = false;
  document.querySelector("[data-cp=aplicar]").hidden = false;
}

let alvosCapas = [];
function escolheuArquivosCapas(lista) {
  const arquivos = [...lista].filter(f => /\.(webp|jpe?g|png|gif|avif)$/i.test(f.name));
  if (!arquivos.length) return avisar("Nenhuma imagem encontrada nessa pasta.");
  const pastaRaiz = (arquivos[0].webkitRelativePath || "").split("/")[0];
  const { alvos, ignorados } = montarGrupos(arquivos);
  alvosCapas = alvos;
  $("cpInicio").hidden = true;
  desenharCapasPasta(alvos);
  if (pastaRaiz && pastaRaiz !== PASTA_CAPAS)
    $("cpLista").insertAdjacentHTML("afterbegin", `<p class="cp-aviso">⚠️ A pasta escolhida se chama "${escapar(pastaRaiz)}". O site procura as imagens em "${PASTA_CAPAS}/": renomeie a pasta para <b>${PASTA_CAPAS}</b>.</p>`);
  if (ignorados.length)
    $("cpLista").insertAdjacentHTML("beforeend", `<p class="dica">${ignorados.length} arquivo(s) sem número no fim do nome foram ignorados: ${ignorados.slice(0, 5).map(escapar).join(", ")}${ignorados.length > 5 ? "…" : ""}</p>`);
}

$("btnCapasPasta").addEventListener("click", () => {
  fecharMenu();
  gruposCapas = [];
  $("cpInicio").hidden = false;
  $("cpLista").innerHTML = "";
  $("cpTrocarRotulo").hidden = true;
  document.querySelector("[data-cp=aplicar]").hidden = true;
  $("cpPasta").value = ""; $("cpArquivos").value = "";
  $("capasPasta").showModal();
});
$("cpPasta").addEventListener("change", (e) => escolheuArquivosCapas(e.target.files));
$("cpArquivos").addEventListener("change", (e) => escolheuArquivosCapas(e.target.files));
$("cpTrocar").addEventListener("change", () => gruposCapas.length && desenharCapasPasta(alvosCapas));

$("capasPasta").addEventListener("change", (e) => {
  const k = e.target.dataset.cpAlvo ?? e.target.dataset.cpUsar;
  if (k === undefined) return;
  const g = gruposCapas[Number(k)];
  if (e.target.dataset.cpAlvo !== undefined) { g.alvo = e.target.value; g.usar = Boolean(g.alvo); }
  else g.usar = e.target.checked && Boolean(g.alvo);
  desenharCapasPasta(alvosCapas);
});

$("capasPasta").addEventListener("click", async (e) => {
  const acao = e.target.closest("[data-cp]")?.dataset.cp;
  if (acao === "fechar") return $("capasPasta").close();
  if (acao !== "aplicar") return;
  const trocar = $("cpTrocar").checked;
  const mudancas = new Map();                   // id → item novo
  const pegar = (i) => mudancas.get(i.id) || { ...i };
  for (const g of gruposCapas.filter(g => g.usar && g.alvo)) {
    const alvo = alvosCapas.find(a => a.chave === g.alvo);
    const p = planoDoGrupo(g, alvosCapas, trocar);
    for (const [i, url] of p.itens) { const n = pegar(i); n.capa = url; n.origem = { ...(n.origem || {}), capa: "manual" }; mudancas.set(i.id, n); }
    if (alvo?.serie && Object.keys(p.faltando).length) {
      const base = [...alvo.serie.itens].sort((a, b) => (a.volume ?? 1e9) - (b.volume ?? 1e9))[0];
      const n = pegar(base);
      n.capasVolumes = { ...(n.capasVolumes || {}), ...p.faltando };
      mudancas.set(base.id, n);
    }
  }
  if (!mudancas.size) return avisar("Nada a mudar.");
  const novos = [...mudancas.values()];
  const antigos = novos.map(n => itens.find(i => i.id === n.id));
  $("capasPasta").close();
  await salvarLote(novos, antigos, `📁 Capas da pasta aplicadas em ${novos.length} ${novos.length === 1 ? "item" : "itens"}.`);
});
