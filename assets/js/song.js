// Elementos da tela da cifra 
const elSongHeader    = document.getElementById('song-header');
const elTransVal      = document.getElementById('transpose-value');
const elSheet         = document.getElementById('chord-sheet');
const elContent       = document.getElementById('song-content');
const elLoading       = document.getElementById('loading-msg');
const elError         = document.getElementById('error-msg');
const elErrorText     = document.getElementById('error-text');
const elBtnDown       = document.getElementById('btn-down');
const elBtnUp         = document.getElementById('btn-up');
const elBtnFavorite   = document.getElementById('btn-favorite');
const elAnalysisSelect = document.getElementById('analysis-select'); // seletor em Configurações
const elBtnShare      = document.getElementById('btn-share');
const elBtnMenu       = document.getElementById('btn-menu');
const elDropdownMenu  = document.getElementById('dropdown-menu');
const elBtnAutoscroll = document.getElementById('btn-autoscroll');
const elBtnDlCho      = document.getElementById('btn-download-cho');
const elBtnDlTxt      = document.getElementById('btn-download-txt');
const elBtnDlPdf      = document.getElementById('btn-download-pdf');
const elBtnEditLocal  = document.getElementById('btn-edit-local');
const elBtnFontDown   = document.getElementById('btn-font-down');
const elBtnFontUp     = document.getElementById('btn-font-up');
const elFontDisp      = document.getElementById('font-size-display');

// Configurações de fonte 
const FONT_SIZES = [10, 12, 14, 16, 18, 20, 22, 24, 26]; // tamanhos disponíveis em px
const FONT_KEY   = 'chordsheets_fontsize'; // chave no localStorage

// Chave dos favoritos no localStorage 
const FAVORITES_KEY = 'chordsheets_favorites';

// Número de WhatsApp que recebe os relatos de erro na cifra
const REPORT_WHATSAPP_NUMBER = '5575999674176';

// Repositório/branch no GitHub usados para gerar o link direto de edição do arquivo .cho
const GITHUB_REPO   = 'realsigmamusic/opencifras';
const GITHUB_BRANCH = 'main';

// Ícones de coração (favorito vazio e favorito preenchido) 
const ICON_HEART      = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="m8 2.748-.717-.737C5.6.281 2.514.878 1.4 3.053c-.523 1.023-.641 2.5.314 4.385.92 1.815 2.834 3.989 6.286 6.357 3.452-2.368 5.365-4.542 6.286-6.357.955-1.886.838-3.362.314-4.385C13.486.878 10.4.28 8.717 2.01zM8 15C-7.333 4.868 3.279-3.04 7.824 1.143q.09.083.176.171a3 3 0 0 1 .176-.17C12.72-3.042 23.333 4.867 8 15"/></svg>`;
const ICON_HEART_FILL = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 1.314C12.438-3.248 23.534 4.735 8 15-7.534 4.736 3.562-3.248 8 1.314"/></svg>`;

// Estado atual da cifra 
let fileUrl;        // caminho do arquivo .cho (vem da URL)
let titleParam;     // título da música (vem da URL)
let artistParam;    // artista (vem da URL)
let keyParam;       // tom original (vem da URL)
let transposeParam; // transposição inicial (vem da URL, se compartilhada com tom)
let TRANS_KEY;      // chave no localStorage para salvar a transposição desta música

let song              = null; // objeto da música parseado pelo ChordSheetJS
let analysisMode      = 'off'; // 'off' | 'replace' | 'line' (preferência global, só vale se a música tiver análise)
let songAnalyses      = null; // análises por ordem de colchete (null = sem análise ou contagem não bateu)
let currentSongText   = null; // texto ChordPro bruto da cifra atual (usado ao criar cópia local de músicas oficiais)
let currentChoBlobUrl = null; // URL do blob do .cho original, para revogar antes de criar um novo
let currentTxtBlobUrl = null; // URL do blob do .txt gerado, para revogar antes de criar um novo
let transpose      = 0;    // quantos semitons estamos transpondo (0 = tom original)
let fontIdx        = 3;    // índice no array FONT_SIZES (3 = 16px, o padrão)

// Escapa caracteres especiais para evitar bugs ao inserir texto no HTML
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Nome-base usado nos três downloads (.cho/.txt/.pdf): mesmo nome do arquivo original,
// ou (pra cifras locais, que não têm um arquivo real) o título salvo na própria cifra
function baseFilename() {
  if (window.LocalSongs.isLocalFile(fileUrl)) {
    const title = (song && song.metadata && song.metadata.title) || titleParam || 'cifra';
    return String(title)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'cifra';
  }
  return (fileUrl || 'cifra').split('/').pop().replace(/\.cho$/i, '');
}

// Lê os parâmetros da URL e atualiza as variáveis de estado
function updateStateFromUrl() {
  const params    = new URLSearchParams(location.search);
  fileUrl         = params.get('file');
  titleParam      = params.get('title')     || '';
  artistParam     = params.get('artist')    || '';
  keyParam        = params.get('key')       || '';
  transposeParam  = params.get('transpose');
  TRANS_KEY       = `chordsheets_transpose_${fileUrl}`;
}

// Atualiza o parâmetro ?transpose= na URL sem recarregar a página (permite compartilhar a cifra já no tom transposto)
function updateUrlParams() {
  const url = new URL(window.location.href);
  if (transpose !== 0) {
    url.searchParams.set('transpose', transpose);
  } else {
    url.searchParams.delete('transpose');
  }
  window.history.replaceState({}, '', url.toString());
}

// TAMANHO DE FONTE ===============================================================================

// Carrega a preferência de fonte salva no dispositivo
function loadFontPref() {
  const saved = localStorage.getItem(FONT_KEY);
  if (saved !== null) {
    const idx = FONT_SIZES.indexOf(Number(saved));
    if (idx !== -1) fontIdx = idx;
  }
  applyFont();
}

// Aplica o tamanho de fonte atual e salva a preferência
function applyFont() {
  const size = FONT_SIZES[fontIdx];
  if (elSheet) elSheet.style.fontSize = size + 'px';
  elFontDisp.textContent = size;
  localStorage.setItem(FONT_KEY, size);
}

elBtnFontDown.addEventListener('click', () => {
  if (fontIdx > 0) { fontIdx--; applyFont(); }
});
elBtnFontUp.addEventListener('click', () => {
  if (fontIdx < FONT_SIZES.length - 1) { fontIdx++; applyFont(); }
});

// TRANSPOSIÇÃO ===================================================================================

// Carrega a transposição salva (ou usa a que veio na URL)
function loadTransposePref() {
  if (transposeParam !== null) {
    // Se a URL já tem um tom (link compartilhado), usa ele
    transpose = Number(transposeParam) || 0;
    saveTransposePref();
  } else {
    // Senão, lê o que estava salvo para esta música
    const saved = localStorage.getItem(TRANS_KEY);
    if (saved !== null) transpose = Number(saved) || 0;
  }
}

// Salva a transposição atual no dispositivo
function saveTransposePref() {
  localStorage.setItem(TRANS_KEY, transpose);
}

// Botões de transpor (subir/descer tom) e resetar
elBtnUp.addEventListener('click', () => {
  transpose++;
  saveTransposePref();
  updateUrlParams();
  renderSheet();
});
elBtnDown.addEventListener('click', () => {
  transpose--;
  saveTransposePref();
  updateUrlParams();
  renderSheet();
});
elTransVal.addEventListener('click', () => {
  // Clique no número do tom = resetar para o original
  transpose = 0;
  saveTransposePref();
  updateUrlParams();
  renderSheet();
});

// FAVORITOS ======================================================================================

// Lê a lista de favoritos do dispositivo
function getFavorites() {
  const saved = localStorage.getItem(FAVORITES_KEY);
  return saved ? JSON.parse(saved) : [];
}

// Atualiza o ícone do botão de favorito (coração vazio ou preenchido)
function updateFavoriteUI() {
  const isFav = getFavorites().includes(fileUrl);
  elBtnFavorite.innerHTML = isFav ? ICON_HEART_FILL : ICON_HEART;
}

// Adiciona ou remove esta música dos favoritos
function toggleFavorite() {
  const favs  = getFavorites();
  const index = favs.indexOf(fileUrl);

  if (index > -1) {
    favs.splice(index, 1); // já era favorito → remove
  } else {
    favs.push(fileUrl);    // não era favorito → adiciona
  }

  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs));
  updateFavoriteUI();
  window.dispatchEvent(new CustomEvent('favoritesChanged')); // avisa o app.js para atualizar a aba Favoritos
}

elBtnFavorite.addEventListener('click', toggleFavorite);

// RENDERIZAÇÃO DA CIFRA ==========================================================================

// Exibe os metadados da música (artista, tom, bpm etc.) no cabeçalho
function renderMetadata(song) {
  if (!song || !song.metadata) return;

  const meta = song.metadata;
  let html   = '';

  if (meta.artist)    html += `<span class="song-meta-item"><strong>Artista:</strong> ${escapeHtml(meta.artist)}</span>`;
  if (meta.composer)  html += `<span class="song-meta-item"><strong>Compositor:</strong> ${escapeHtml(meta.composer)}</span>`;
  if (meta.album)     html += `<span class="song-meta-item"><strong>Álbum:</strong> ${escapeHtml(meta.album)}</span>`;
  if (meta.year)      html += `<span class="song-meta-item"><strong>Ano:</strong> ${escapeHtml(meta.year)}</span>`;
  if (meta.copyright) html += `<span class="song-meta-item"><strong>Copyright:</strong> ${escapeHtml(meta.copyright)}</span>`;
  if (meta.key)       html += `<span class="song-meta-item"><strong>Tom:</strong> ${escapeHtml(meta.key)}</span>`;
  // Aviso de tom alterado: começa escondido e é preenchido por updateKeyNotice() a cada renderização
  html += `<span class="song-meta-item key-notice" id="key-notice" role="status" hidden></span>`;
  if (meta.time)      html += `<span class="song-meta-item"><strong>Compasso:</strong> ${escapeHtml(meta.time)}</span>`;
  if (meta.tempo)     html += `<span class="song-meta-item"><strong>bpm:</strong> ${escapeHtml(meta.tempo)}</span>`;
  const chordCount = song.getChords().length;
  if (chordCount)     html += `<span class="song-meta-item"><strong>Acordes:</strong> ${chordCount}</span>`;

  elSongHeader.innerHTML = html;
}

// Deixa explícito quando a cifra NÃO está no tom original (transpose !== 0):
// mostra um aviso no cabeçalho (com tom original → atual, se a música tiver {key:})
// e destaca o botão do contador de semitons
function updateKeyNotice(transposed) {
  const transposto = transpose !== 0;
  elTransVal.classList.toggle('is-transposed', transposto);

  const el = document.getElementById('key-notice');
  if (!el) return;

  if (!transposto) {
    el.hidden = true;
    el.textContent = '';
    return;
  }

  const sinal    = transpose > 0 ? '+' : '';
  const original = song && song.metadata && song.metadata.key;
  const atual    = transposed && transposed.metadata && transposed.metadata.key;

  let texto = `Fora do tom original (${sinal}${transpose})`;
  if (original && atual && original !== atual) {
    texto += ` — original: ${original} · atual: ${atual}`;
  }

  el.textContent = texto;
  el.title       = 'Toque no número ao lado das setas para voltar ao tom original';
  el.hidden      = false;
}

// Desenha o rótulo de mudança de tom ("C:", "Am:") sempre embutido na linha, na altura dos
// acordes, logo antes da coluna onde o tom muda. Igual em qualquer modo de visualização.
function insertKeyLabels(transposed, tokenSelector) {
  if (!window.KeyLabels) return;
  const tokens = elSheet.querySelectorAll(tokenSelector); // mesma ordem dos pares acorde/letra
  window.KeyLabels.compute(transposed).forEach(({ pairIndex, key }) => {
    const text = window.KeyLabels.format(key);
    const col  = text && tokens[pairIndex] && tokens[pairIndex].closest('.column');
    if (!col || !col.closest('.row')) return;
    const label = document.createElement('div');
    label.className   = 'key-label';
    label.textContent = text;
    col.before(label);
  });
}

// Renderiza a cifra com os acordes no tom atual
function renderSheet() {
  if (!song) return;

  // Transpõe e converte para HTML usando o ChordSheetJS
  const transposed  = song.transpose(transpose);
  const formatter   = new ChordSheetJS.HtmlDivFormatter();
  elSheet.innerHTML = formatter.format(transposed);

  // Ajustes visuais tipográficos no HTML geral
  elSheet.innerHTML = elSheet.innerHTML.replace(/\.\.\./g, '…');

  // 1. Extrai todos os acordes originais (já transpostos) diretamente do AST
  const originalChords = [];
  transposed.lines.forEach(line => {
    line.items.forEach(item => {
      // Garante a extração apenas de itens ChordLyricsPair (que contêm acordes)
      if ('chords' in item) {
        originalChords.push(item.chords);
      }
    });
  });

  // 1b. Análise de cada elemento, alinhada a originalChords: a lista de análises é por ordem
  // de colchete, e pares sem acorde (só letra) não têm colchete, então não consomem análise.
  const analysisByIndex = [];
  let bracketIdx = 0;
  originalChords.forEach(c => {
    const has = c && String(c).trim() !== '';
    analysisByIndex.push(has && songAnalyses ? songAnalyses[bracketIdx] : null);
    if (has) bracketIdx++;
  });
  const showAnalysis = analysisMode === 'replace' && hasAnyAnalysis();
  const showLine     = analysisMode === 'line'    && hasAnyAnalysis();

  // 2. Sincroniza o array de acordes limpos com os elementos do DOM
  const TOKEN_SELECTOR = '.chord, .rhythm-symbol, .barline, .instruction, .no-chord';

  elSheet.querySelectorAll(TOKEN_SELECTOR).forEach((el, index) => {
    if (!el.classList.contains('chord')) return;

    const rawChord = originalChords[index];
    if (!rawChord || rawChord.trim() === '') return;

    // Modo "linha extra": acorde, letra e, por último, a análise (o preenchimento das
    // colunas vizinhas é feito depois do laço)
    if (showLine) {
      const a = analysisByIndex[index];
      const line = document.createElement('div');
      line.className = 'analysis-line';
      if (a) line.innerHTML = window.ChordAnalysis.toHtml(a.raw);
      const col = el.parentElement;
      const lyr = col && col.querySelector(':scope > .lyrics');
      if (lyr) lyr.after(line); else el.after(line);
    }

    // Modo "substituir": no lugar do acorde entra a análise; sem análise, o acorde
    // original continua, em cor apagada (D1-A: o layout não "pula" ao alternar)
    if (showAnalysis) {
      const a = analysisByIndex[index];
      if (a) {
        el.innerHTML = window.ChordAnalysis.toHtml(a.raw);
        el.classList.add('chord-analysis');
        return;
      }
      el.classList.add('chord-dim');
    }

    try {
        // Separa internamente usando o parser da biblioteca
        const parsed = ChordSheetJS.Chord.parse(rawChord.trim());
        
        if (parsed) {
          const rootStr = parsed.root.toString();
          let suffixStr = parsed.suffix || '';
          
          // CORREÇÃO: Remove o "m" duplicado do sufixo se a raiz já o possuir
          if (rootStr.endsWith('m') && suffixStr.startsWith('m')) {
            suffixStr = suffixStr.substring(1);
          }
          
          // Trata apenas as qualidades/extensões
          suffixStr = suffixStr
          //.replace(/\+/gi, 'aug')
            .replace(/ma7/gi, 'Δ7')
            .replace(/7M/gi, 'Δ7');

          // Montagem manual higienizada
          let html = escapeHtml(rootStr);
          
          if (suffixStr) {
          //html += `<sup>${escapeHtml(suffixStr)}</sup>`;
            html += `<span>${escapeHtml(suffixStr)}</span>`;
          }
          
          // Adiciona o baixo invertido como subscrito
          if (parsed.bass) {
          //html += `<sub>/${escapeHtml(parsed.bass.toString())}</sub>`;
            html += `<span>/${escapeHtml(parsed.bass.toString())}</span>`;
          }
          
          el.innerHTML = html;
        } else {
          // Fallback: Parser não identificou a estrutura
          el.innerHTML = escapeHtml(rawChord.trim());
        }
        } catch (e) {
      el.innerHTML = escapeHtml(rawChord.trim());
    }
  });

  // Modo "linha extra": nas linhas que receberam ao menos uma análise, as outras colunas
  // ganham uma linha vazia do mesmo tamanho, e a letra vazia (que o CSS esconde) volta a
  // ocupar espaço, para a análise ficar sempre na mesma altura
  if (showLine) {
    elSheet.querySelectorAll('.row').forEach(row => {
      if (!row.querySelector('.analysis-line')) return;
      const cols = row.querySelectorAll(':scope > .column');
      const hasLyrics = [...row.querySelectorAll('.lyrics')].some(l => l.textContent.trim() !== '');
      if (hasLyrics) row.classList.add('analysis-row');
      cols.forEach(col => {
        if (col.querySelector('.analysis-line')) return;
        const pad = document.createElement('div');
        pad.className = 'analysis-line';
        col.appendChild(pad);
      });
    });
  }

  // Rótulos de mudança de tom ({key:} no meio da música): independem da análise e do modo de
  // visualização (sempre "E:" / "Am:", inline). Inseridos DEPOIS do laço
  // acima, para não mexer no alinhamento por índice entre acordes e elementos do DOM.
  insertKeyLabels(transposed, TOKEN_SELECTOR);

  // Atualiza o contador de semitons (+2, -1 etc.)
  elTransVal.textContent = (transpose >= 0 ? '+' : '') + transpose;
  updateKeyNotice(transposed);

  // Gera o .txt (acordes sobre a letra, em texto puro) no tom atual, para download
  const txtFormatter = new ChordSheetJS.ChordsOverWordsFormatter();
  const txtContent   = txtFormatter.format(transposed);

  if (currentTxtBlobUrl) {
    URL.revokeObjectURL(currentTxtBlobUrl);
  }
  const txtBlob     = new Blob([txtContent], { type: 'text/plain' });
  currentTxtBlobUrl = URL.createObjectURL(txtBlob);
  elBtnDlTxt.href   = currentTxtBlobUrl;

  const baseName    = baseFilename();
  const transSuffix = transpose !== 0 ? `_${transpose >= 0 ? '+' : ''}${transpose}` : '';
  elBtnDlTxt.download = `${baseName}${transSuffix}.txt`;

  // Link para reportar erro e rodapé
  elSheet.appendChild(buildReportErrorLink());

  const footer = document.createElement('div');
  footer.style.cssText = 'margin-top:2rem; padding-top:0.75rem; border-top:1px solid var(--border-color); font-size:0.75rem; color:var(--tertiary-color); text-align:center; margin-bottom:1.25rem;';
  footer.textContent   = `ChordSheetJS v${ChordSheetJS.version}`;
  elSheet.appendChild(footer);
}

// Monta o link "Cifra ou letra errada? Clique aqui para reportar", que abre o WhatsApp
// já com uma mensagem pronta (título, artista, tom atual e link da cifra). O usuário só
// precisa completar descrevendo o erro e apertar enviar — não é possível enviar sozinho
// sem essa confirmação do usuário, por restrição do próprio navegador/WhatsApp.
function buildReportErrorLink() {
  const wrap = document.createElement('div');
  wrap.className = 'report-error-wrap';

  const link = document.createElement('a');
  link.className   = 'report-error-link';
  link.target      = '_blank';
  link.rel         = 'noopener';
  link.textContent = 'Cifra ou letra errada? Clique aqui para reportar';
  link.href        = buildReportErrorUrl();

  wrap.appendChild(link);
  return wrap;
}

function buildReportErrorUrl() {
  const titulo  = (song && song.metadata && song.metadata.title)  || titleParam  || 'Sem título';
  const artista = (song && song.metadata && song.metadata.artist) || artistParam || '';
  const tomTxt  = (transpose !== 0) ? ` (transposta ${transpose >= 0 ? '+' : ''}${transpose})` : '';

  let mensagem = `Olá! Encontrei um possível erro na cifra de "${titulo}"`;
  if (artista) mensagem += ` - ${artista}`;
  mensagem += `${tomTxt}.\nLink: ${window.location.href}`;

  // Link direto para editar o arquivo no GitHub (só o dono do repo consegue salvar)
  if (fileUrl) {
    const path = fileUrl.replace(/^\.?\//, '').split('/').map(encodeURIComponent).join('/');
    mensagem += `\nEditar: https://github.com/${GITHUB_REPO}/blob/${GITHUB_BRANCH}/${path}`;
  }

  mensagem += `\n\nO erro é: `;

  return `https://wa.me/${REPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`;
}

// COMPARTILHAR ===================================================================================

elBtnShare.addEventListener('click', async () => {
  // Monta a URL com o tom atual embutido (para quem receber já ver no tom certo)
  const urlObj = new URL(location.href);
  if (transpose !== 0) {
    urlObj.searchParams.set('transpose', transpose);
  } else {
    urlObj.searchParams.delete('transpose');
  }
  const shareUrl = urlObj.toString();

  const titulo  = song?.metadata?.title  || titleParam;
  const artista = song?.metadata?.artist || artistParam;
  const texto   = `Cifra de ${titulo} - ${artista}`.trim();

  const shareData = { title: titulo, text: texto, url: shareUrl };

  try {
    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      // Usa o compartilhamento nativo do celular (WhatsApp, etc.)
      await navigator.share(shareData);
    } else {
      // Fallback: copia para a área de transferência
      await navigator.clipboard.writeText(`${texto}\n${shareUrl}`);
      elBtnShare.textContent = 'Copiado!';
      setTimeout(() => elBtnShare.textContent = 'Compartilhar', 2000);
    }
  } catch (e) {
    console.warn('Compartilhamento falhou', e);
  }
});

// BAIXAR PDF ======================================================================================

// Os vendors do PDF (jsPDF + ChordSheetJS/pdf) são grandes (~1.1MB juntos), então só
// carregamos sob demanda, no primeiro clique em "Baixar .pdf" — não no carregamento da página.
let pdfLibPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Falha ao carregar ${src}`));
    document.head.appendChild(script);
  });
}

function loadPdfLib() {
  if (window.ChordSheetJSPdf) return Promise.resolve();
  if (!pdfLibPromise) {
    // jsPDF precisa vir primeiro: o bundle do ChordSheetJS/pdf espera window.jspdf.jsPDF já disponível
    pdfLibPromise = loadScript('./assets/vendor/jspdf.umd.min.js')
      .then(() => loadScript('./assets/vendor/chordsheetjs-pdf.min.js'))
      .catch(err => {
        pdfLibPromise = null; // permite tentar de novo em caso de falha (ex: sem internet na 1ª vez)
        throw err;
      });
  }
  return pdfLibPromise;
}

// Rodapé de cada página do PDF. Monta: "<assinatura> · OpenCifras v2.10.4 · 03/12/2026".
// - versão: reaproveita o que o app.js já leu do sw.js e pôs na tela (#app-version); some se não houver
// - data: o dia em que o PDF foi gerado (formato brasileiro)
// Deixe PDF_FOOTER_SIGNATURE vazio e desligue as partes que não quiser; tudo vazio = sem rodapé.
const PDF_FOOTER_SIGNATURE = 'Real Sigma Music - Rio Real - BA';
const PDF_FOOTER_SHOW_VERSION = true;
const PDF_FOOTER_SHOW_DATE    = true;

function buildPdfFooterText() {
  const parts = [];
  if (PDF_FOOTER_SIGNATURE) parts.push(PDF_FOOTER_SIGNATURE);

  if (PDF_FOOTER_SHOW_VERSION) {
    const v = (document.getElementById('app-version')?.textContent || '').trim(); // ex.: "v2.10.4"
    parts.push(v ? `OpenCifras ${v}` : 'OpenCifras');
  }
  if (PDF_FOOTER_SHOW_DATE) parts.push(new Date().toLocaleDateString('pt-BR')); // ex.: 03/12/2026

  return parts.join(' · ');
}

elBtnDlPdf.addEventListener('click', async () => {
  if (!song) return;

  const label = elBtnDlPdf.querySelector('span');
  const originalLabel = label.textContent;
  label.textContent = 'Gerando PDF…';
  elBtnDlPdf.disabled = true;

  try {
    await loadPdfLib();

    const transposed = song.transpose(transpose);
    const footerText = buildPdfFooterText();
    const formatter  = new ChordSheetJSPdf.PdfFormatter({
      layout: {
        chordDiagrams: { enabled: false }, // app é "universal" (não só violão/guitarra), sem diagramas
        footer: footerText
          ? {
              height: 30,
              content: [{
                type: 'text',
                value: footerText,
                style: { name: 'Helvetica', style: 'normal', size: 9, color: '#8b8b8b' },
                position: { x: 'center', y: 0 }
              }]
            }
          : { height: 0, content: [] }
      }
    });
    formatter.format(transposed);

    const baseName    = baseFilename();
    const transSuffix = transpose !== 0 ? `_${transpose >= 0 ? '+' : ''}${transpose}` : '';
    formatter.getDocumentWrapper().save(`${baseName}${transSuffix}.pdf`);
  } catch (e) {
    console.warn('Falha ao gerar PDF', e);
    alert('Não foi possível gerar o PDF. Verifique sua conexão e tente novamente.');
  } finally {
    label.textContent  = originalLabel;
    elBtnDlPdf.disabled = false;
  }
});

// BAIXAR PNG =====================================================================================

// Gera UMA imagem com a cifra inteira (início ao fim), pensada pra colocar em vídeo-aula ou capa.
// Sem biblioteca extra: a cifra é montada fora da tela numa largura fixa (independente do
// tamanho do celular), e cada pedaço de texto/fundo é desenhado num <canvas> usando as
// posições reais medidas pelo navegador. Assim o PNG sai igual ao que aparece no app
// (tema claro/escuro, cor dos acordes, refrão destacado), só que maior e nítido.
const PNG_EXPORT = {
  width:    1920,        // largura do layout em px (1080 = bom pra vídeo vertical e feed)
  fontSize: 80,          // tamanho da fonte da cifra na imagem (px)
  padding:  80,          // margem em volta, em px
  maxScale: 2,           // nitidez: 2 = imagem com o dobro de pixels (2160 px de largura)
  maxArea:  16000000,    // limite de pixels totais (iOS/Safari falha acima disso)
  maxSide:  16384        // limite de altura/largura do canvas
};

const elBtnDlPng = elBtnDlPdf.cloneNode(true);
elBtnDlPng.id = 'btn-download-png';
elBtnDlPng.removeAttribute('title');
{
  const icon = elBtnDlPng.querySelector('svg');
  if (icon) {
    icon.outerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.2" cy="6" r="1.1" fill="currentColor" stroke="none"/><path d="M2 12.5l3.8-3.8 2.7 2.7 2-2 3.5 3.1"/></svg>';
  }
  const label = elBtnDlPng.querySelector('span');
  if (label) label.textContent = 'Baixar .png';
}
elBtnDlPdf.after(elBtnDlPng);

// Desenha um nó de texto linha por linha, usando a posição real de cada caractere
function pngDrawTextNode(ctx, node, offX, offY) {
  const el   = node.parentElement;
  const cs   = getComputedStyle(el);
  ctx.font         = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle    = cs.color;
  ctx.textBaseline = 'alphabetic';

  const metrics = ctx.measureText('Mg');
  const ascent  = metrics.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.9;
  const text    = node.nodeValue;
  const range   = document.createRange();

  let line = '', lineLeft = 0, lineTop = null;
  const flush = () => {
    if (line) ctx.fillText(line, lineLeft - offX, lineTop - offY + ascent);
    line = '';
  };

  for (let i = 0; i < text.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect) continue; // espaço "colapsado" pelo navegador (não aparece na tela)
    if (lineTop === null || Math.abs(rect.top - lineTop) > 2) {
      flush();
      lineTop  = rect.top;
      lineLeft = rect.left;
    }
    line += text[i];
  }
  flush();
}

// Fundo (com cantos arredondados) e borda esquerda de um elemento, se tiver
function pngDrawBox(ctx, el, offX, offY) {
  const cs   = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const x = rect.left - offX, y = rect.top - offY;
  const bg = cs.backgroundColor;
  const hasBg = bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';

  if (hasBg) {
    ctx.fillStyle = bg;
    const r = [
      parseFloat(cs.borderTopLeftRadius)     || 0,
      parseFloat(cs.borderTopRightRadius)    || 0,
      parseFloat(cs.borderBottomRightRadius) || 0,
      parseFloat(cs.borderBottomLeftRadius)  || 0
    ];
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, rect.width, rect.height, r);
    else ctx.rect(x, y, rect.width, rect.height);
    ctx.fill();
  }

  const bw = parseFloat(cs.borderLeftWidth) || 0;
  if (bw > 0 && cs.borderLeftStyle !== 'none') {
    ctx.fillStyle = cs.borderLeftColor;
    ctx.fillRect(x, y, bw, rect.height);
  }
}

async function renderSheetToPngBlob() {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;

  // 1. Monta uma cópia da cifra fora da tela, na largura/fonte fixas da exportação
  const host = document.createElement('div');
  host.style.cssText =
    `position:fixed; left:-100000px; top:0; box-sizing:border-box; overflow:visible;` +
    `width:${PNG_EXPORT.width}px; padding:${PNG_EXPORT.padding}px; background:var(--body-bg);`;

  const clone = elSheet.cloneNode(true);
  clone.removeAttribute('id');
  clone.classList.add('chord-sheet');
  clone.style.fontSize = PNG_EXPORT.fontSize + 'px';
  clone.style.marginTop = '0';

  // A margem entre seções no CSS está em rem (fixa em 16px), então não acompanha a fonte
  // da imagem. Em "em" ela escala junto com o texto, mantendo a mesma proporção do app.
  clone.querySelectorAll('.paragraph').forEach(p => { p.style.marginBottom = '1.5em'; });

  // Tira o que só faz sentido na tela: link de reportar erro e rodapé "ChordSheetJS vX"
  const report = clone.querySelector('.report-error-wrap');
  if (report) {
    if (report.nextElementSibling) report.nextElementSibling.remove();
    report.remove();
  }

  // Linha com artista e tom, logo abaixo do título
  const meta   = (song && song.metadata) || {};
  const artist = meta.artist || artistParam || '';
  const parts  = [];
  if (artist) parts.push(artist);
  if (transpose !== 0) parts.push(`Transposta ${transpose > 0 ? '+' : ''}${transpose}`);
  else if (meta.key)   parts.push(`Tom: ${meta.key}`);
  if (parts.length) {
    const info = document.createElement('div');
    info.textContent = parts.join('  •  ');
    info.style.cssText = 'font-size:0.8em; margin:0.35em 0 1.25em 0; color:var(--info-text-emphasis);';
    const anchor = clone.querySelector('h2.subtitle') || clone.querySelector('h1.title');
    if (anchor) anchor.after(info); else clone.prepend(info);
  }

  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    // 2. Mede o tamanho final e escolhe a nitidez que cabe nos limites do navegador
    const hostRect = host.getBoundingClientRect();
    const W = Math.ceil(Math.max(hostRect.width, host.scrollWidth));
    const H = Math.ceil(Math.max(hostRect.height, host.scrollHeight));

    const scale = Math.max(0.5, Math.min(
      PNG_EXPORT.maxScale,
      Math.sqrt(PNG_EXPORT.maxArea / (W * H)),
      PNG_EXPORT.maxSide / H,
      PNG_EXPORT.maxSide / W
    ));

    const canvas = document.createElement('canvas');
    canvas.width  = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = getComputedStyle(host).backgroundColor || '#fff';
    ctx.fillRect(0, 0, W, H);

    // 3. Percorre os elementos na ordem do DOM: primeiro o fundo, depois o texto de cada um
    const offX = hostRect.left, offY = hostRect.top;
    const all  = [clone, ...clone.querySelectorAll('*')];
    for (const el of all) {
      pngDrawBox(ctx, el, offX, offY);
      for (const node of el.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) {
          pngDrawTextNode(ctx, node, offX, offY);
        }
      }
    }

    return await new Promise((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob falhou')), 'image/png');
    });
  } finally {
    host.remove();
  }
}

elBtnDlPng.addEventListener('click', async () => {
  if (!song) return;

  const label = elBtnDlPng.querySelector('span');
  const originalLabel = label ? label.textContent : '';
  if (label) label.textContent = 'Gerando PNG…';
  elBtnDlPng.disabled = true;

  try {
    const blob = await renderSheetToPngBlob();
    const url  = URL.createObjectURL(blob);

    const transSuffix = transpose !== 0 ? `_${transpose >= 0 ? '+' : ''}${transpose}` : '';
    const a = document.createElement('a');
    a.href     = url;
    a.download = `${baseFilename()}${transSuffix}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) {
    console.warn('Falha ao gerar PNG', e);
    alert('Não foi possível gerar a imagem. Tente novamente.');
  } finally {
    if (label) label.textContent = originalLabel;
    elBtnDlPng.disabled = false;
  }
});

// MENU DROPDOWN (⋮) ==============================================================================

elBtnMenu.addEventListener('click', (e) => {
  e.stopPropagation();
  elDropdownMenu.classList.toggle('open');
});

// Fecha o menu ao clicar em qualquer item dele, ou fora dele
elDropdownMenu.addEventListener('click', () => elDropdownMenu.classList.remove('open'));
document.addEventListener('click', () => elDropdownMenu.classList.remove('open'));

// AUTOSCROLL =====================================================================================

let autoscrollInterval = null;
const AUTOSCROLL_STEP_PX   = 1;    // quantos pixels rola a cada passinho
const AUTOSCROLL_MIN_MS    = 16;   // intervalo mais rápido entre passinhos (velocidade 10)
const AUTOSCROLL_MAX_MS    = 127;  // intervalo mais lento entre passinhos (velocidade 1)
const AUTOSCROLL_SPEED_KEY = 'chordsheets_autoscroll_speed';

const elAutoscrollSpeedWrap  = document.getElementById('autoscroll-speed-wrap');
const elAutoscrollSpeedInput = document.getElementById('autoscroll-speed');

function getSavedAutoscrollSpeed() {
  try {
    const saved = Number(localStorage.getItem(AUTOSCROLL_SPEED_KEY));
    return (saved >= 1 && saved <= 10) ? saved : 5;
  } catch (e) {
    return 5;
  }
}

// Converte o valor do slider (1 = mais lento, 10 = mais rápido) no intervalo em ms usado pelo setInterval
function speedToIntervalMs(speed) {
  const ratio = (speed - 1) / 9;
  return Math.round(AUTOSCROLL_MAX_MS - ratio * (AUTOSCROLL_MAX_MS - AUTOSCROLL_MIN_MS));
}

if (elAutoscrollSpeedInput) elAutoscrollSpeedInput.value = getSavedAutoscrollSpeed();

function autoscrollTick() {
  window.scrollBy(0, AUTOSCROLL_STEP_PX);
  // Chegou ao fim da página → para sozinho
  if ((window.innerHeight + window.scrollY) >= document.body.scrollHeight) {
    stopAutoscroll();
  }
}

function stopAutoscroll() {
  if (autoscrollInterval) {
    clearInterval(autoscrollInterval);
    autoscrollInterval = null;
  }
  elBtnAutoscroll.classList.remove('active');
  // O controle de velocidade só faz sentido com a rolagem ativa
  if (elAutoscrollSpeedWrap) elAutoscrollSpeedWrap.style.display = 'none';
}

function startAutoscroll() {
  const speed = elAutoscrollSpeedInput ? Number(elAutoscrollSpeedInput.value) : 5;
  autoscrollInterval = setInterval(autoscrollTick, speedToIntervalMs(speed));
  elBtnAutoscroll.classList.add('active');
  if (elAutoscrollSpeedWrap) elAutoscrollSpeedWrap.style.display = 'flex';
}

elBtnAutoscroll.addEventListener('click', () => {
  if (autoscrollInterval) {
    stopAutoscroll();
  } else {
    startAutoscroll();
  }
});

// Ajusta a velocidade em tempo real (reinicia o interval que já está rodando) e lembra a preferência
if (elAutoscrollSpeedInput) {
  elAutoscrollSpeedInput.addEventListener('input', () => {
    try { localStorage.setItem(AUTOSCROLL_SPEED_KEY, elAutoscrollSpeedInput.value); } catch (e) {}
    if (autoscrollInterval) {
      clearInterval(autoscrollInterval);
      autoscrollInterval = setInterval(autoscrollTick, speedToIntervalMs(Number(elAutoscrollSpeedInput.value)));
    }
  });
}

// Se o usuário rolar manualmente enquanto o autoscroll está ativo, ele para (evita "briga" entre os dois)
// window.addEventListener('wheel', () => { if (autoscrollInterval) stopAutoscroll(); });
// window.addEventListener('touchmove', () => { if (autoscrollInterval) stopAutoscroll(); }, { passive: true });

// CONTROLE DE TELA (loading / erro / conteúdo) ===================================================

// Mostra a mensagem de erro e esconde o resto
function showError(msg) {
  elLoading.style.display = 'none';
  elContent.style.display = 'none';
  elError.style.display   = 'block';
  elErrorText.textContent = msg;
}

// Esconde o loading e mostra a cifra
function showContent() {
  elLoading.style.display = 'none';
  elError.style.display   = 'none';
  elContent.style.display = 'block';
}

// INICIALIZAÇÃO DA CIFRA =========================================================================

// Busca o texto ChordPro da cifra atual — da rede (arquivo .cho real) ou do
// localStorage (cifra local do usuário), dependendo do que fileUrl representa
function fetchSongText(url) {
  if (window.LocalSongs.isLocalFile(url)) {
    const raw = window.LocalSongs.get(window.LocalSongs.idFromFile(url));
    if (!raw) return Promise.reject(new Error('Esta cifra local não foi encontrada. Ela pode ter sido excluída neste aparelho.'));
    return Promise.resolve(raw.content);
  }
  return fetch(url).then(r => {
    if (!r.ok) throw new Error('Música não encontrada. Verifique sua conexão.');
    return r.text();
  });
}

// ANÁLISE HARMÔNICA ==============================================================================
const ANALYSIS_KEY = 'chordsheets_analysis_on';

// A música tem ao menos uma análise e a contagem de colchetes bateu?
function hasAnyAnalysis() {
  return !!songAnalyses && songAnalyses.some(a => a);
}

const ANALYSIS_MODES = ['off', 'replace', 'line'];
function loadAnalysisPref() {
  analysisMode = 'off';
  try {
    const v = localStorage.getItem(ANALYSIS_KEY);
    if (v === '1') analysisMode = 'replace';          // valor antigo (liga/desliga)
    else if (ANALYSIS_MODES.includes(v)) analysisMode = v;
  } catch (e) {}
  if (elAnalysisSelect) elAnalysisSelect.value = analysisMode;
}

// O seletor fica em Configurações. Vale para todas as músicas; em cifras sem análise
// (ou com a contagem de colchetes errada) nada muda na tela.
if (elAnalysisSelect) {
  elAnalysisSelect.addEventListener('change', () => {
    analysisMode = ANALYSIS_MODES.includes(elAnalysisSelect.value) ? elAnalysisSelect.value : 'off';
    try { localStorage.setItem(ANALYSIS_KEY, analysisMode); } catch (e) {}
    renderSheet();
  });
}

// Carrega e renderiza a cifra indicada na URL (?file=...)
function initSong() {
  updateStateFromUrl();
  if (!fileUrl) return; // se não tem ?file= na URL, não faz nada

  document.title = titleParam;
  loadFontPref();
  loadTransposePref();
  loadAnalysisPref();
  updateFavoriteUI();

  fetchSongText(fileUrl)
    .then(text => {
      if (!text) throw new Error('Conteúdo vazio.');
      currentSongText = text;

      // Faz o parse do formato ChordPro (.cho) para um objeto JS
      const parser = new ChordSheetJS.ChordProParser();
      // Separa a análise harmônica ([G7*V7]) do acorde: a biblioteca só vê [G7].
      // currentSongText continua com o texto original (análise inclusa), usado na cópia/edição local;
      // o .cho baixado usa ChordAnalysis.strip() e sai sem análise.
      const split = window.ChordAnalysis.split(text);
      song = parser.parse(split.text);
      // Fase 2+: análise por ordem de colchete; só vale se a contagem bater com o parse
      songAnalyses = window.ChordAnalysis.matches(song, split) ? split.analyses : null;

      renderMetadata(song);

      // Prepara o botão de download do .cho. A exportação é "limpa": sem a análise harmônica
      // ([G7*V7] -> [G7]), que só funciona neste app e quebraria a cifra em outros.
      if (currentChoBlobUrl) {
        URL.revokeObjectURL(currentChoBlobUrl); // libera o blob da música anterior
      }
      const blob          = new Blob([window.ChordAnalysis.strip(text)], { type: 'text/plain' });
      currentChoBlobUrl   = URL.createObjectURL(blob);
      elBtnDlCho.href     = currentChoBlobUrl;
      elBtnDlCho.download = `${baseFilename()}.cho`;

      renderSheet();
      showContent();
    })
    .catch(err => showError(err.message));
}

elBtnEditLocal.addEventListener('click', () => {
  // Cifra já é local → edita direto o conteúdo salvo
  if (window.LocalSongs.isLocalFile(fileUrl)) {
    window.openChoEditor(window.LocalSongs.idFromFile(fileUrl));
    return;
  }

  // Cifra oficial → cria uma cópia local editável com o conteúdo atual e passa
  // a apontar a tela para essa cópia, sem afetar o arquivo oficial original
  if (!currentSongText) return;

  const newId   = window.LocalSongs.save(null, currentSongText);
  const newFile = window.LocalSongs.PREFIX + newId;

  const url = new URL(window.location.href);
  url.searchParams.set('file', newFile);
  url.searchParams.delete('transpose');
  window.history.pushState({}, '', url.toString());

  initSong();
  window.openChoEditor(newId);
});

// Se a cifra local aberta agora for editada ou excluída (pela aba Configurações,
// por exemplo), recarrega a tela pra refletir a mudança na hora
window.addEventListener('localSongsChanged', () => {
  if (fileUrl && window.LocalSongs.isLocalFile(fileUrl)) initSong();
});

// Recarrega a cifra ao usar o botão "voltar" do browser
window.addEventListener('popstate', initSong);
initSong();