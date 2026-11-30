// "24 doors, 24 towns" (Advent no mapa): 1 cidade por dia de 1 a 24 de dezembro, com um baú dourado na rua.
// A porta do dia vem do servidor (api/conto.php "io" -> api/_porte.php); as próximas cidades ficam em segredo.
// Aqui: chip no topo, calendário (#advent), facho de luz sobre a cidade no mapa. O baú é de js/tesori.js.
import * as THREE from 'three';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const giornoUK = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());

export class Porte {
  constructor(D, ui, mappa) { this.D = D; this.ui = ui; this.mappa = mappa; this.oggi = null; }

  // resposta do servidor (null = fora do período): redesenha chip e facho
  imposta(p) {
    const l = p ? this.D.comunePorIstat.get(p.istat)?.luogo : null;
    this.oggi = l ? { ...p, luogo: l } : null;
    this.ricevuta = giornoUK();
    this.facho();
    this.ui.ligarChips();
    if (location.hash === '#advent' && this.oggi) this.apri();
  }
  get aperte() { return new Set(this.ui.conto?.p?.porte ?? []); }
  get fatta() { return !!this.oggi && this.aperte.has(this.oggi.giorno); }

  // virou o dia em Londres com o site aberto: pede a porta nova
  async ricarica() {
    if (this._r || giornoUK() === this.ricevuta) return;
    this._r = true;
    try { const j = await this.ui.conto.api('io'); this.ui.conto.p = j.profilo; this.imposta(j.porta); } catch { /* fica a de ontem: o servidor recusa */ }
    this._r = false;
  }
  // a porta de hoje é nesta cidade? (usado ao entrar a pé)
  valida(l) {
    this.ricarica();
    return this.oggi?.luogo === l ? { istat: this.oggi.istat, aperta: this.fatta } : null;
  }

  chip() {
    const p = this.oggi;
    return this.fatta ? `🎁 <b>Door ${p.n}</b> opened! Next one at midnight` : `🎁 <b>Door ${p.n}</b> is open: <b>${esc(p.luogo.nome)}</b> · ${p.crediti} 💰`;
  }
  aberta(r) {
    if (r?.crediti) this.ui.aviso(`🎁 Door ${r.n} opened! +${r.crediti} 💰 · ${r.aperte}/${this.oggi?.totale ?? 24}`);
    else this.ui.aviso('🎁 You’ve already opened today’s door: come back at midnight!');
    this.ui.ligarChips();
  }

  // ---------- calendário ----------
  apri() {
    const p = this.oggi;
    if (!p) return this.ui.aviso('🎁 The Advent doors aren’t open right now.');
    if (location.hash !== '#advent') history.replaceState(null, '', '#advent');
    const ap = this.aperte, pas = new Map((p.passate ?? []).map(x => [x.n, x]));
    const nome = istat => this.D.comunePorIstat.get(istat)?.nome ?? '';
    const cel = Array.from({ length: p.totale }, (_, i) => {
      const n = i + 1, x = pas.get(n);
      if (n === p.n) return `<div class="po oggi${this.fatta ? ' ok' : ''}"><b>${n}</b><i>${this.fatta ? '✅' : '🎁'}</i><small>${esc(p.luogo.nome)}</small></div>`;
      if (x) return `<div class="po ${ap.has(x.giorno) ? 'ok' : 'persa'}"><b>${n}</b><i>${ap.has(x.giorno) ? '✅' : '💨'}</i><small>${esc(nome(x.istat))}</small></div>`;
      return `<div class="po chiusa"><b>${n}</b><i>🔒</i><small>&nbsp;</small></div>`;
    }).join('');
    const ct = this.ui.conto?.p, n = [...pas.values()].filter(x => ap.has(x.giorno)).length + (this.fatta ? 1 : 0);
    const passo = this.fatta ? `<div class="ms-ok">✔ Door ${p.n} opened. The next town opens at midnight (UK time).</div>`
      : !ct ? '<p class="nota">You need a free account to walk in and open the door.</p>'
        : !ct.conta ? '<p class="nota">Link your Instagram in your account first: the house on the map has to be yours.</p>' : '';
    this.ui.abrir(`<h2>🎁 24 doors, 24 towns</h2>
      <div class="sub">A new town every day until Christmas Eve. Walk in, find the <b>golden chest</b>, get <b>${p.crediti} 💰</b>.</div>
      <div class="ms-card"><span class="ms-ic">🎁</span><div class="ms-tx"><b>Door ${p.n}: ${esc(p.luogo.nome)}</b><small>${esc(p.luogo.regione.nome)} · open until midnight (UK time)</small></div>${this.fatta ? '' : `<button data-passeggia="luogo:${p.luogo.id}">🚶 Go</button>`}</div>
      ${passo}
      <div class="po-griglia">${cel}</div>
      <p class="nota">You’ve opened <b>${n}</b> of ${p.n} so far. One door a day per house: if you miss a day, that door stays shut. Credits never turn back into money and can’t buy points, roles or votes.</p>
      <div class="bottoni"><button class="sec" data-luogo="${p.luogo.id}">📍 See ${esc(p.luogo.nome)}</button></div>`);
  }

  // ---------- facho de luz sobre a cidade do dia (visto do país inteiro) ----------
  facho() {
    if (!this.luce) {
      const mat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true });
      const cono = (r0, r1, c) => {
        const g = new THREE.CylinderGeometry(r1, r0, 1, 16, 1, true); g.translate(0, 0.5, 0);
        const y = g.attributes.position, cor = new Float32Array(y.count * 3);   // some para cima
        for (let i = 0; i < y.count; i++) cor.fill(y.getY(i) > 0.5 ? 0 : 1, i * 3, i * 3 + 3);
        g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
        return new THREE.Mesh(g, mat(c));
      };
      this.luce = new THREE.Group();
      this.luce.add(cono(0.045, 0.06, '#FFB300'), cono(0.014, 0.02, '#FFF3C4'));
      this.luce.renderOrder = 8; this.luce.visible = false;
      this.mappa.scene.add(this.luce);
      this.mappa.aoMover.push(() => this.muoviFacho());
    }
    this.muoviFacho();
    this.mappa.sujo = true;
  }
  muoviFacho() {
    const d = this.mappa.dist, l = this.oggi?.luogo;
    this.luce.visible = !!l && d > 6 && !this.mappa.passeggio;
    if (!this.luce.visible) return;
    const s = d * 0.2;
    this.luce.position.set(l.x, this.mappa.altura(l.x, l.z), l.z);
    this.luce.scale.set(s, s * 1.1, s);
  }
}
