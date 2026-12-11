/* -----------------------------------------------------------------
   PARTE S — NUVEM (Supabase): login e a mesma estante em todo aparelho
   Como funciona:
   • Sem login: tudo como antes, só neste aparelho (IndexedDB).
   • Com login: o banco passa a ser o "bancoNuvem", que tem as MESMAS
     funções dos outros (listar, salvar, apagar) — lembra da "interface"
     da PARTE A? Por isso o resto do site nem percebe a troca.
   • O bancoNuvem guarda uma CÓPIA no aparelho. Sem internet, você
     continua usando a cópia; o que mudar entra numa "fila de pendentes"
     que é enviada quando a internet voltar.
   • Se dois aparelhos mudarem o mesmo item, vale a última mudança.
------------------------------------------------------------------ */
const TABELA_NUVEM = "itens";
let nuvem = null;          // cliente do Supabase
let usuario = null;        // quem está logado (null = ninguém)
let bdLocal = null;        // banco deste aparelho, usado como cópia
let estadoNuvem = "";      // "ok", "offline", "sincronizando" ou "erro"
let ultimaSincronizacao = 0;

const nuvemConfigurada = () => Boolean(NUVEM_CONFIG.url && NUVEM_CONFIG.chave);

/* ---- Fila de pendentes (mudanças feitas sem internet) ----
   Guardamos só { id, apagar }: na hora de enviar, pegamos a versão
   mais nova do item na cópia local. */
function lerPendentes() {
  try { return JSON.parse(lerPref("pendentes-nuvem") || "[]"); } catch { return []; }
}
function gravarPendentes(lista) { gravarPref("pendentes-nuvem", JSON.stringify(lista)); }
function adicionarPendente(id, apagar = false) {
  const lista = lerPendentes().filter(p => p.id !== id);
  lista.push({ id, apagar });
  gravarPendentes(lista);
}

// Uma linha da tabela no Supabase a partir de um item
const linha = (item) => ({ user_id: usuario.id, id: item.id, dados: item });

// Divide uma lista grande em pedaços (o Supabase tem limites por pedido)
const emPedacos = (lista, tamanho) =>
  Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, n) => lista.slice(n * tamanho, (n + 1) * tamanho));

async function enviarItens(lista) {
  for (const pedaco of emPedacos(lista, 500)) {
    const { error } = await nuvem.from(TABELA_NUVEM).upsert(pedaco.map(linha), { onConflict: "user_id,id" });
    if (error) throw error;
  }
}
async function apagarNaNuvem(ids) {
  for (const pedaco of emPedacos(ids, 100)) {
    const { error } = await nuvem.from(TABELA_NUVEM).delete().eq("user_id", usuario.id).in("id", pedaco);
    if (error) throw error;
  }
}

// O Supabase devolve NO MÁXIMO 1.000 linhas por consulta. Por isso buscamos
// em páginas (0–999, 1000–1999, …) até ter todas. O "count" diz quantas são
// no total, então sabemos quando parar mesmo se o limite da página for outro.
const PAGINA_NUVEM = 1000;
async function buscarTudoNaNuvem() {
  const linhas = [];
  let total = Infinity;
  while (linhas.length < total) {
    const { data, error, count } = await nuvem.from(TABELA_NUVEM)
      .select("id, dados", { count: "exact" })
      .order("id")
      .range(linhas.length, linhas.length + PAGINA_NUVEM - 1);
    if (error) throw error;
    if (typeof count === "number") total = count;
    if (!data.length) break;
    linhas.push(...data);
    if (typeof count !== "number" && data.length < PAGINA_NUVEM) break;
  }
  // segurança: se não veio tudo, não deixamos o espelho apagar nada
  if (Number.isFinite(total) && linhas.length < total) throw new Error(`Nuvem: vieram ${linhas.length} de ${total}`);
  return linhas.map(l => l.dados).filter(i => i && i.id && i.titulo);
}

// Envia o que ficou na fila. Devolve true se a fila ficou vazia.
async function enviarPendentes() {
  const fila = lerPendentes();
  if (!fila.length) return true;
  const locais = new Map((await bdLocal.listar()).map(i => [i.id, i]));
  const salvar = fila.filter(p => !p.apagar && locais.has(p.id)).map(p => locais.get(p.id));
  const apagar = fila.filter(p => p.apagar).map(p => p.id);
  await enviarItens(salvar);
  await apagarNaNuvem(apagar);
  gravarPendentes([]);
  return true;
}

/* ---- Fila de envio ----
   Cada gravação vai para a nuvem UMA DE CADA VEZ, na ordem em que foi feita.
   (Antes, duas gravações seguidas do mesmo volume — data e depois preço —
   podiam chegar invertidas e a nuvem ficava com a versão sem o preço.) */
let filaNuvem = Promise.resolve();
function naFila(tarefa) {
  const vez = filaNuvem.then(tarefa, tarefa);
  filaNuvem = vez.catch(() => {});
  return vez;
}
// o que foi gravado NESTE aparelho nesta sessão: { id → atualizadoEm }
const gravadosAqui = new Map();

// Deixa a cópia do aparelho igual à nuvem (só grava o que mudou).
// Exceção: se você gravou o item aqui depois da versão que veio da nuvem
// (a busca começou antes da sua gravação chegar lá), fica a SUA versão.
async function espelharLocal(listaNuvem) {
  const locais = new Map((await bdLocal.listar()).map(i => [i.id, i]));
  const naNuvem = new Set(listaNuvem.map(i => i.id));
  const final = [];
  for (const item of listaNuvem) {
    const local = locais.get(item.id);
    const minha = gravadosAqui.get(item.id);
    if (local && minha && minha > (item.atualizadoEm || 0) && (local.atualizadoEm || 0) >= minha) {
      final.push(local);
      adicionarPendente(local.id);                       // garante que a nuvem receba
      continue;
    }
    if (JSON.stringify(local) !== JSON.stringify(item)) await bdLocal.salvar(item);
    final.push(item);
  }
  for (const [id, local] of locais) {
    if (naNuvem.has(id)) continue;
    if (gravadosAqui.has(id)) { final.push(local); adicionarPendente(id); }   // criado aqui agora há pouco
    else await bdLocal.apagar(id);
  }
  return final;
}

/* ---- O banco "nuvem": mesma interface dos outros ---- */
const bancoNuvem = {
  nome: "nuvem",
  async listar() {
    try {
      mudarEstado("sincronizando");
      await filaNuvem;                                   // espera as gravações em andamento
      await naFila(enviarPendentes);
      const lista = await espelharLocal(await buscarTudoNaNuvem());
      if (lerPendentes().length) naFila(enviarPendentes).catch(() => {});
      ultimaSincronizacao = Date.now();
      mudarEstado("ok");
      return lista;
    } catch (erro) {
      console.warn("Nuvem indisponível, usando a cópia do aparelho:", erro);
      mudarEstado(navigator.onLine ? "erro" : "offline");
      return bdLocal.listar();
    }
  },
  async salvar(item) {
    item = { ...item, atualizadoEm: Math.max(Date.now(), (gravadosAqui.get(item.id) || 0) + 1) };
    gravadosAqui.set(item.id, item.atualizadoEm);
    await bdLocal.salvar(item);                    // primeiro no aparelho (rápido)
    await naFila(async () => {
      try { await enviarItens([item]); }
      catch { adicionarPendente(item.id); mudarEstado(navigator.onLine ? "erro" : "offline"); }
    });
  },
  async apagar(id) {
    gravadosAqui.delete(id);
    await bdLocal.apagar(id);
    await naFila(async () => {
      try { await apagarNaNuvem([id]); }
      catch { adicionarPendente(id, true); mudarEstado(navigator.onLine ? "erro" : "offline"); }
    });
  },
};

/* ---- Botão ☁️ no topo: mostra o estado ---- */
function mudarEstado(estado) {
  estadoNuvem = estado;
  atualizarBotaoConta();
}
function atualizarBotaoConta() {
  const botao = $("btnConta");
  if (!nuvemConfigurada()) { botao.hidden = true; return; }
  botao.hidden = false;
  const pendentes = lerPendentes().length;
  if (!usuario) botao.textContent = "☁️ Entrar";
  else if (estadoNuvem === "sincronizando") botao.textContent = "⏳ Sincronizando…";
  else if (pendentes) botao.textContent = `⏳ ${pendentes} pendente${pendentes > 1 ? "s" : ""}`;
  else if (estadoNuvem === "offline") botao.textContent = "📴 Offline";
  else if (estadoNuvem === "erro") botao.textContent = "⚠️ Nuvem";
  else botao.textContent = "☁️ Sincronizado";
  botao.title = usuario ? `Conectado como ${usuario.email}` : "Entrar para sincronizar seus aparelhos";
  if ($("conta").open) desenharConta();
}

/* ---- Entrar e sair ---- */
async function entrarNaNuvem(user) {
  if (usuario && usuario.id === user.id) return;   // já estava dentro
  usuario = user;
  mudarEstado("sincronizando");
  try {
    await enviarPendentes();
    const naNuvem = await buscarTudoNaNuvem();
    const ids = new Set(naNuvem.map(i => i.id));
    const soAqui = (await bdLocal.listar()).filter(i => !ids.has(i.id));
    if (soAqui.length) {
      // Este aparelho tem itens que a conta não tem: perguntamos o que fazer
      bd = bdLocal;
      perguntarMigracao(soAqui, naNuvem.length);
      return;
    }
  } catch (erro) {
    console.warn(erro);
  }
  bd = bancoNuvem;
  await recarregar();
  avisar(`☁️ Conectado como ${user.email}`);
}

async function sairDaNuvem() {
  usuario = null;
  bd = bdLocal;               // volta a usar só o aparelho (a cópia continua aqui)
  gravarPendentes([]);
  mudarEstado("");
  await recarregar();
}

// Pergunta o que fazer com os itens que só existem neste aparelho
function perguntarMigracao(soAqui, totalNuvem) {
  $("contaConteudo").innerHTML = `
    <div class="conta-corpo">
      <p><b>Este aparelho tem ${soAqui.length} ${soAqui.length === 1 ? "item que não está" : "itens que não estão"} na sua conta</b>
        ${totalNuvem ? `(a conta já tem ${totalNuvem})` : "(a conta está vazia)"}.</p>
      <p>O que você quer fazer com ${soAqui.length === 1 ? "ele" : "eles"}?</p>
      <div class="conta-botoes">
        <button type="button" class="btn principal" data-migrar="enviar">☁️ Enviar para a minha conta</button>
        <button type="button" class="btn" data-migrar="descartar">Usar só o que está na conta</button>
      </div>
      <p class="dica">Ao escolher "usar só o que está na conta", baixamos antes um backup com os itens deste aparelho, por segurança.</p>
    </div>`;
  if (!$("conta").open) $("conta").showModal();
  $("conta").dataset.migrar = JSON.stringify(soAqui.map(i => i.id));
}

async function resolverMigracao(escolha) {
  const ids = new Set(JSON.parse($("conta").dataset.migrar || "[]"));
  const soAqui = (await bdLocal.listar()).filter(i => ids.has(i.id));
  try {
    if (escolha === "enviar") {
      mudarEstado("sincronizando");
      await enviarItens(soAqui.map(i => ({ ...i, atualizadoEm: Date.now() })));
      avisar(`☁️ ${soAqui.length} itens enviados para a sua conta.`);
    } else {
      baixar(JSON.stringify({ versao: 1, exportadoEm: new Date().toISOString(), itens: soAqui }, null, 2),
        `minha-estante-deste-aparelho-${hojeISO()}.json`, "application/json");
      avisar("Backup dos itens deste aparelho baixado. Usando a sua conta.");
    }
  } catch (erro) {
    avisar("Não consegui falar com a nuvem agora. Tente de novo.");
    return;
  }
  delete $("conta").dataset.migrar;
  $("conta").close();
  bd = bancoNuvem;
  await recarregar();
}

/* ---- Janela da conta ---- */
function desenharConta(mensagem = "") {
  if ($("conta").dataset.migrar) return;     // a pergunta de migração tem prioridade
  const msg = mensagem ? `<p class="conta-msg">${mensagem}</p>` : "";
  if (usuario) {
    const pendentes = lerPendentes().length;
    const quando = ultimaSincronizacao ? new Date(ultimaSincronizacao).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—";
    const textos = { ok: "☁️ Tudo sincronizado", sincronizando: "⏳ Sincronizando…", offline: "📴 Sem internet: usando a cópia deste aparelho",
      erro: "⚠️ A nuvem não respondeu. Suas mudanças estão guardadas aqui e serão enviadas depois." };
    $("contaConteudo").innerHTML = `
      <div class="conta-corpo">
        ${msg}
        <p>Conectado como <b>${escapar(usuario.email)}</b></p>
        <p>${textos[estadoNuvem] || ""}${pendentes ? ` · ${pendentes} mudança${pendentes > 1 ? "s" : ""} esperando envio` : ""}</p>
        <p class="dica">Última sincronização: ${quando} · ${itens.length} itens na estante.</p>
        <div class="conta-botoes">
          <button type="button" class="btn principal" data-conta="sincronizar">↻ Sincronizar agora</button>
          <button type="button" class="btn" data-conta="sair">Sair</button>
        </div>
        <p class="dica">Ao sair, uma cópia da estante continua neste aparelho.</p>
      </div>`;
    return;
  }
  $("contaConteudo").innerHTML = `
    <form class="conta-corpo" id="formConta">
      ${msg}
      <p>Entre para ter <b>a mesma estante</b> no computador, no notebook e no celular.</p>
      <label>E-mail <input name="email" type="email" required autocomplete="email" placeholder="voce@exemplo.com"></label>
      <label>Senha <input name="senha" type="password" minlength="6" autocomplete="current-password" placeholder="mínimo 6 caracteres"></label>
      <div class="conta-botoes">
        <button type="submit" class="btn principal" data-conta="entrar">Entrar</button>
        <button type="button" class="btn" data-conta="criar">Criar conta</button>
        <button type="button" class="link" data-conta="esqueci">Esqueci a senha</button>
      </div>
      <p class="dica">Seus livros ficam numa conta só sua. Ninguém mais consegue ver.</p>
    </form>
    <div class="rodape-form"><button type="button" class="btn" data-conta="fechar">Fechar</button></div>`;
}

function abrirConta(mensagem = "") {
  // guarda o que já foi digitado, para não sumir ao redesenhar a janela
  const antes = $("formConta")?.elements;
  const email = antes?.email.value || "", senha = antes?.senha.value || "";
  desenharConta(mensagem);
  const depois = $("formConta")?.elements;
  if (depois) { depois.email.value = email; depois.senha.value = senha; }
  if (!$("conta").open) $("conta").showModal();
}

// Mensagens de erro do Supabase em português
function traduzirErro(erro) {
  const m = (erro && erro.message || "").toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme o seu e-mail primeiro (veja a caixa de entrada e o spam).";
  if (m.includes("already registered") || m.includes("already been registered")) return "Esse e-mail já tem conta. Use Entrar.";
  if (m.includes("password")) return "A senha precisa ter pelo menos 6 caracteres.";
  if (m.includes("rate limit")) return "Muitas tentativas. Espere um pouco e tente de novo.";
  if (m.includes("fetch") || m.includes("network")) return "Sem conexão com a nuvem. Verifique a internet.";
  return "Não deu certo: " + (erro && erro.message || "erro desconhecido");
}

const enderecoDoSite = () => location.origin + location.pathname;

$("conta").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  if (!f.senha.value) return abrirConta("Digite a senha.");
  const { error } = await nuvem.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
  if (error) return abrirConta(traduzirErro(error));
  $("conta").close();      // o onAuthStateChange cuida do resto
});

$("conta").addEventListener("click", async (e) => {
  if (e.target === $("conta")) return $("conta").close();
  const migrar = e.target.closest("[data-migrar]")?.dataset.migrar;
  if (migrar) return resolverMigracao(migrar);

  const acao = e.target.closest("[data-conta]")?.dataset.conta;
  if (!acao || acao === "entrar") return;
  const form = $("formConta");
  const email = form ? form.elements.email.value.trim() : "";
  const senha = form ? form.elements.senha.value : "";

  if (acao === "fechar") $("conta").close();
  if (acao === "criar") {
    if (!email || senha.length < 6) return abrirConta("Para criar a conta, digite o e-mail e uma senha com pelo menos 6 caracteres.");
    const { data, error } = await nuvem.auth.signUp({ email, password: senha, options: { emailRedirectTo: enderecoDoSite() } });
    if (error) return abrirConta(traduzirErro(error));
    if (!data.session) return abrirConta(`📧 Conta criada! Enviamos um e-mail para <b>${escapar(email)}</b>. Clique no link de confirmação e depois entre aqui.`);
    $("conta").close();
  }
  if (acao === "esqueci") {
    if (!email) return abrirConta("Digite o seu e-mail e clique de novo em \"Esqueci a senha\".");
    const { error } = await nuvem.auth.resetPasswordForEmail(email, { redirectTo: enderecoDoSite() });
    abrirConta(error ? traduzirErro(error) : "📧 Se esse e-mail tiver conta, você vai receber um link para criar uma senha nova.");
  }
  if (acao === "sincronizar") { await recarregar(); desenharConta(); }
  if (acao === "sair") {
    await nuvem.auth.signOut();
    $("conta").close();
  }
});

// Veio do link "esqueci a senha": pede a senha nova
function pedirNovaSenha() {
  $("contaConteudo").innerHTML = `
    <form class="conta-corpo" id="formNovaSenha">
      <p><b>Crie uma senha nova</b></p>
      <label>Nova senha <input name="nova" type="password" minlength="6" required autocomplete="new-password"></label>
      <div class="conta-botoes"><button type="submit" class="btn principal">Salvar senha</button></div>
    </form>`;
  if (!$("conta").open) $("conta").showModal();
  $("formNovaSenha").addEventListener("submit", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const { error } = await nuvem.auth.updateUser({ password: e.target.elements.nova.value });
    if (error) return avisar(traduzirErro(error));
    $("conta").close();
    avisar("Senha trocada!");
  }, { once: true });
}

$("btnConta").addEventListener("click", () => abrirConta());

/* ---- Começo: liga a nuvem depois que o site local carregou ---- */
async function iniciarNuvem() {
  if (!nuvemConfigurada()) return atualizarBotaoConta();
  bdLocal = bd;
  atualizarBotaoConta();
  try {
    await carregarScript("js/vendor/supabase.js");
  } catch {
    return mudarEstado("offline");
  }
  nuvem = supabase.createClient(NUVEM_CONFIG.url, NUVEM_CONFIG.chave);

  // Avisa a cada entrada/saída. (setTimeout: o Supabase pede para não
  // chamar outras funções dele de dentro deste aviso.)
  nuvem.auth.onAuthStateChange((evento, sessao) => {
    setTimeout(() => {
      if (evento === "PASSWORD_RECOVERY") return pedirNovaSenha();
      if (sessao && sessao.user) entrarNaNuvem(sessao.user);
      else if (evento === "SIGNED_OUT" || (evento === "INITIAL_SESSION" && usuario)) sairDaNuvem();
      else atualizarBotaoConta();
    }, 0);
  });
}

// Ao voltar para o site (trocou de aba/app) ou quando a internet volta: busca novidades
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && usuario && Date.now() - ultimaSincronizacao > 15000) recarregar();
});
window.addEventListener("online", () => { if (usuario) recarregar(); });
window.addEventListener("offline", () => { if (usuario) mudarEstado("offline"); });

inicioPronto.then(iniciarNuvem);
