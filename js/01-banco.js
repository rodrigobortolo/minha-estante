/* -----------------------------------------------------------------
   PARTE A — BANCO DE DADOS
   Tentamos 3 formas de guardar os dados, da melhor para a pior:
     1. IndexedDB    → banco do navegador, aguenta muitos itens e capas
     2. localStorage → mais simples, mas com limite de ~5 MB
     3. memória      → último recurso: some ao fechar a página
   Todas têm as MESMAS funções (listar, salvar, apagar). Assim o resto
   do programa não precisa saber qual está sendo usada. Isso se chama
   "interface" — uma ideia muito usada em programação.
------------------------------------------------------------------ */
const NOME_BANCO = "minha-estante";
const TABELA = "itens";          // no IndexedDB, "tabela" se chama object store

// ---- 1. IndexedDB (funciona com "eventos"; embrulhamos em Promises) ----
function abrirBanco() {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(NOME_BANCO, 1);
    // roda só na primeira vez (ou quando a versão do banco muda)
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore(TABELA, { keyPath: "id" });
    };
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}

async function operacao(modo, acao) {
  const banco = await abrirBanco();
  return new Promise((resolve, reject) => {
    const tabela = banco.transaction(TABELA, modo).objectStore(TABELA);
    const pedido = acao(tabela);
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}

const bancoIndexedDB = {
  nome: "IndexedDB",
  listar:  ()     => operacao("readonly",  t => t.getAll()),
  salvar:  (item) => operacao("readwrite", t => t.put(item)),   // cria OU atualiza
  apagar:  (id)   => operacao("readwrite", t => t.delete(id)),
};

// ---- 2. localStorage (guarda tudo como um texto JSON) ----
const bancoLocalStorage = {
  nome: "localStorage",
  async listar() { return JSON.parse(localStorage.getItem(NOME_BANCO) || "[]"); },
  async salvar(item) {
    const lista = (await this.listar()).filter(i => i.id !== item.id);
    lista.push(item);
    localStorage.setItem(NOME_BANCO, JSON.stringify(lista));
  },
  async apagar(id) {
    const lista = (await this.listar()).filter(i => i.id !== id);
    localStorage.setItem(NOME_BANCO, JSON.stringify(lista));
  },
};

// ---- 3. Memória (um array simples) ----
const memoria = [];
const bancoMemoria = {
  nome: "memória",
  async listar() { return [...memoria]; },
  async salvar(item) {
    const pos = memoria.findIndex(i => i.id === item.id);
    pos >= 0 ? (memoria[pos] = item) : memoria.push(item);
  },
  async apagar(id) {
    const pos = memoria.findIndex(i => i.id === id);
    if (pos >= 0) memoria.splice(pos, 1);
  },
};

// Testa cada opção e devolve a primeira que funcionar
async function escolherBanco() {
  try { await bancoIndexedDB.listar(); return bancoIndexedDB; } catch {}
  try { await bancoLocalStorage.listar(); localStorage.setItem("teste", "1"); return bancoLocalStorage; } catch {}
  return bancoMemoria;
}

let bd = bancoMemoria;   // trocado em iniciar()

// Gera um id único (com plano B para navegadores antigos)
function novoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
