# 📚 Minha Estante

Catálogo pessoal de **HQs, mangás, revistas e livros**, feito em HTML, CSS e JavaScript puro, sem frameworks.
Projeto de estudo.

## Como usar

- **No computador:** dê dois cliques em `index.html`.
- **Na internet:** publicado pelo GitHub Pages (veja abaixo).

Os dados ficam salvos **no navegador** (IndexedDB). Cada navegador e cada endereço têm a sua própria estante.
Para levar a coleção de um lugar para outro, use **💾 Dados → Exportar backup** e depois **Importar**.

## Funções

- Cadastro com busca online por ISBN ou título (BrasilAPI, Google Books e Open Library, juntando os dados)
- Coleções agrupadas com painel de volumes, progresso e volumes faltantes
- Ficha com status, nota, progresso de leitura e origem de cada dado (🌐 online / ✍️ digitado)
- Visões: Grade, Tabela, Séries, Faltantes e Estatísticas
- Filtros por tipo, status, gênero, editora, tags, autor e mês de leitura
- Ações em lote, completar dados online, desfazer
- Leitura do código de barras (ISBN) com a câmera do celular ou do PC
- Backup (.json) e planilha (.csv), tema claro/escuro e atalhos de teclado (aperte `?`)

## Estrutura

```
index.html                    estrutura da página
css/estilo.css                aparência
js/01-banco.js                banco de dados (IndexedDB, localStorage ou memória)
js/02-estado.js               estado da tela, utilidades e avisos
js/03-grade.js                grade de cards e coleções
js/04-colecao-faltantes.js    painel da coleção e aba Faltantes
js/05-filtros-alertas.js      filtros especiais e lembrete de backup
js/06-tabela-estatisticas.js  tabela ordenável e estatísticas
js/07-series-ficha.js         séries e ficha do item
js/08-formulario.js           formulário, origem dos dados e duplicados
js/09-cliques.js              cliques na grade e nos filtros
js/10-backup-planilha.js      backup JSON e planilha CSV
js/11-tema-atalhos.js         tema e atalhos de teclado
js/12-busca-online.js         busca online, gêneros e capas
js/13-lote.js                 seleção, edição em lote e completar dados
js/14-inicio.js               início: escolhe o banco e carrega os dados
js/15-camera.js               leitor de código de barras (câmera)
js/vendor/                    biblioteca ZXing (lê códigos de barras), licença Apache 2.0
```

Os arquivos de `js/` são carregados **em ordem** (veja o fim do `index.html`):
cada um pode usar o que foi criado nos anteriores.

## Publicar no GitHub Pages

1. No GitHub, abra o repositório → **Settings** → **Pages**.
2. Em *Branch*, escolha `main` e a pasta `/ (root)` → **Save**.
3. Em 1 ou 2 minutos o site fica em `https://SEU-USUARIO.github.io/minha-estante/`.
