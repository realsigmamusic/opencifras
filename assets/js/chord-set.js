// Filtro por acordes: normalização e casamento.
// Cada acorde vira "raiz + tríade": 12 notas (0 = C ... 11 = B) e 4 qualidades
// (M maior, m menor, d diminuto, a aumentado). Extensões (7, 9, 11, sus, add) e baixo
// invertido (D/F#) são ignorados. Bb e A#m são a mesma nota, então enarmônicos não importam.
// Uma música guarda só a lista de acordes distintos, ex.: ["0M","2M","4m","7M"].
// O casamento testa as 12 transposições: não depende de {key} nem da análise harmônica.
// UMD: usado no navegador (app.js, local-songs.js) e no Node (build.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChordSet = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const NAMES   = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const SUFFIX  = { M: '', m: 'm', d: 'dim', a: '+' };
  const QUALITIES = ['M', 'm', 'd', 'a'];

  // Acorde = raiz [A-G] + acidente opcional + sufixo conhecido + baixo opcional.
  // Sufixo restrito evita tomar marcadores como [Coro] ou [Intro] por acorde.
  const CHORD_RE = /^([A-G])([#b]?)((?:maj|min|dim|aug|add|sus|alt|m|M|[0-9]|[#b+\-°ø]|\([^)]*\))*)(?:\/[A-G][#b]?)?$/;

  // "Am7/G" -> { pc: 9, q: 'm', key: '9m' }; null se não for acorde
  function parse(text) {
    const m = CHORD_RE.exec(String(text).trim());
    if (!m) return null;
    let pc = NOTE_PC[m[1]];
    if (m[2] === '#') pc++;
    if (m[2] === 'b') pc--;
    pc = (pc + 12) % 12;

    const s = m[3];
    let q = 'M';
    if (/^dim|^°/.test(s) || /m7\(?b5\)?|ø/.test(s)) q = 'd';
    else if (/^(aug|\+)/.test(s)) q = 'a';
    else if (/^(m(?!aj)|min|-)/.test(s)) q = 'm';   // "m" não pode ser o início de "maj"
    return { pc, q, key: pc + q };
  }

  // Lê o texto ChordPro (já sem a análise harmônica) e devolve os acordes distintos, ordenados.
  function fromSource(source) {
    const set = new Set();
    String(source == null ? '' : source).split('\n').forEach(line => {
      const t = line.trim();
      if (t.startsWith('{') || t.startsWith('#')) return;
      (t.match(/\[([^\]]+)\]/g) || []).forEach(b => {
        const c = parse(b.slice(1, -1));
        if (c) set.add(c.key);
      });
    });
    return [...set].sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));
  }

  // "9m" -> "Am" (nome mostrado na tela)
  function label(key) {
    const pc = parseInt(key, 10);
    return NAMES[pc] + SUFFIX[key.slice(String(pc).length)];
  }

  function shifted(key, shift) {
    const pc = parseInt(key, 10);
    return ((pc + shift) % 12) + key.slice(String(pc).length);
  }

  // Semitons -5..+6 (o menor deslocamento equivalente a 0..11)
  function signed(shift) { return shift > 6 ? shift - 12 : shift; }

  // songChords: lista da música; known: lista de acordes que o aluno sabe.
  // opts.anyKey (padrão true): aceita transpor; senão só o tom original.
  // opts.tolerance (padrão 0): quantos acordes fora da lista são aceitos.
  // Retorna null (não serve) ou { transpose, missing: ["Am"] } com a melhor transposição:
  // menos acordes faltando, depois sem transpor, depois a menor transposição.
  function match(songChords, known, opts) {
    opts = opts || {};
    const anyKey = opts.anyKey !== false;
    const tolerance = opts.tolerance || 0;
    if (!songChords || !songChords.length || !known || !known.length) return null;

    const knownSet = known instanceof Set ? known : new Set(known);
    let best = null;
    for (let shift = 0; shift < (anyKey ? 12 : 1); shift++) {
      const missing = [];
      for (const c of songChords) {
        const k = shifted(c, shift);
        if (!knownSet.has(k)) missing.push(k);
      }
      if (missing.length > tolerance) continue;
      const cand = { shift, missing };
      if (!best
        || missing.length < best.missing.length
        || (missing.length === best.missing.length && Math.abs(signed(shift)) < Math.abs(signed(best.shift)))) {
        best = cand;
      }
    }
    return best && { transpose: signed(best.shift), missing: best.missing.map(label) };
  }

  return { parse, fromSource, label, match, QUALITIES, NAMES, SUFFIX };
});
