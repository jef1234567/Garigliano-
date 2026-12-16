import { tuning } from '../config/tuning';
import type { GameSession } from '../systems/GameSession';
import { ICONS } from './icons';

// Interface en vol (HTML par-dessus la 3D) : pause, mini-carte, manche à air, sortie, guide d'altitude,
// soutes, bouton LARGUER, messages.

export class Hud {
  private readonly el: HTMLElement;
  private readonly minimap: HTMLCanvasElement;
  private readonly windSvg: HTMLElement;
  private readonly windLabel: HTMLElement;
  private readonly sortie: HTMLElement;
  private readonly fills: HTMLElement[];
  private readonly tons: HTMLElement;
  private readonly dropBtn: HTMLButtonElement;
  private readonly altimeter: HTMLElement;
  private readonly marker: HTMLElement;
  private banner: HTMLElement | null = null;
  private bannerTimer = 0;

  constructor(container: HTMLElement, private readonly session: GameSession, onPause: () => void, onDrop: () => void) {
    this.el = container;
    this.el.innerHTML = `
      <div class="hud-top">
        <button class="btn icon secondary" data-act="pause" aria-label="Pause">${ICONS.pause}</button>
        <div class="minimap glass"><canvas width="600" height="60"></canvas></div>
        <div class="wind glass" aria-label="Vent"><span class="sock">${ICONS.windsock}</span><span class="wind-label"></span></div>
        <div class="sortie glass"></div>
      </div>
      <div class="altimeter" aria-hidden="true"><div class="marker"></div></div>
      <div class="tanks glass"><div class="tank"><div class="fill"></div></div><div class="tank"><div class="fill"></div></div><div class="tons">0 t</div></div>
      <button class="drop-btn" aria-label="Larguer">${ICONS.drop}<span>LARGUER</span></button>`;
    this.minimap = this.el.querySelector('canvas') as HTMLCanvasElement;
    this.windSvg = this.el.querySelector('.sock') as HTMLElement;
    this.windLabel = this.el.querySelector('.wind-label') as HTMLElement;
    this.sortie = this.el.querySelector('.sortie') as HTMLElement;
    this.fills = [...this.el.querySelectorAll<HTMLElement>('.tank .fill')];
    this.tons = this.el.querySelector('.tons') as HTMLElement;
    this.dropBtn = this.el.querySelector('.drop-btn') as HTMLButtonElement;
    this.altimeter = this.el.querySelector('.altimeter') as HTMLElement;
    this.marker = this.el.querySelector('.marker') as HTMLElement;
    this.buildAltimeter();
    (this.el.querySelector('[data-act="pause"]') as HTMLElement).addEventListener('pointerup', onPause);
    // Appui immédiat : réponse la plus rapide possible.
    this.dropBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onDrop();
    });
    this.el.hidden = false;
  }

  /** Bandes du guide d'altitude : verte (bonne hauteur), jaune, grise (trop haut). */
  private buildAltimeter(): void {
    const { groundY } = this.session.level;
    const top = tuning.flight.ceilingY;
    const span = groundY - top;
    const zone = (fromH: number, toH: number, color: string): string => {
      const y1 = ((groundY - toH - top) / span) * 100;
      const y2 = ((groundY - fromH - top) / span) * 100;
      return `<div class="zone" style="top:${Math.max(0, y1)}%;height:${y2 - Math.max(0, y1)}%;background:${color}"></div>`;
    };
    this.altimeter.insertAdjacentHTML(
      'afterbegin',
      zone(0, tuning.drop.greenMax, 'rgba(47,191,113,0.9)') +
        zone(tuning.drop.greenMax, tuning.drop.yellowMax, 'rgba(255,198,41,0.9)') +
        zone(tuning.drop.yellowMax, span, 'rgba(160,170,180,0.8)'),
    );
  }

  update(): void {
    const s = this.session;
    const { scoop, fire } = s;
    // Soutes.
    scoop.tanks.forEach((t, i) => {
      const fill = this.fills[i];
      if (fill) fill.style.height = `${(t / tuning.scoop.tankCapacityT) * 100}%`;
    });
    this.tons.textContent = `${scoop.totalT.toFixed(1)} t`;
    this.dropBtn.classList.toggle('disabled', scoop.totalT <= 0 || s.release.active);
    // Vent : la manche à air pointe dans le sens du vent, plus ou moins gonflée.
    const w = fire.wind;
    this.windSvg.style.transform = `scaleX(${w < 0 ? -1 : 1}) scaleY(${0.55 + 0.45 * Math.abs(w)})`;
    this.windLabel.textContent = `${Math.round(Math.abs(w) * 40)} km/h`;
    this.sortie.textContent = `Sortie ${s.sorties}`;
    // Guide d'altitude : visible à l'approche du feu.
    const show = s.approachingFire && scoop.totalT > 0;
    this.altimeter.style.opacity = show ? '1' : '0';
    const span = s.level.groundY - tuning.flight.ceilingY;
    this.marker.style.top = `${((s.planeBottomY - tuning.flight.ceilingY) / span) * 100}%`;
    this.drawMinimap();
    if (this.banner && performance.now() > this.bannerTimer) {
      this.banner.remove();
      this.banner = null;
    }
  }

  /** Message central (« Remonte ! », « Plein ! »…). */
  say(text: string, kind: 'warn' | 'info' = 'info', durationMs = 1400): void {
    this.banner?.remove();
    this.banner = document.createElement('div');
    this.banner.className = `banner ${kind}`;
    this.banner.textContent = text;
    this.el.append(this.banner);
    this.bannerTimer = performance.now() + durationMs;
  }

  /** Mini-carte : lac, arbres, cellules du feu (couleur selon l'intensité), maisons, avion. */
  private drawMinimap(): void {
    const ctx = this.minimap.getContext('2d');
    if (!ctx) return;
    const { level, fire, flight } = this.session;
    const W = this.minimap.width;
    const H = this.minimap.height;
    const k = W / level.length;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(120,170,90,0.55)';
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
    ctx.fillStyle = '#3fa6e8';
    ctx.fillRect(level.lake.start * k, H * 0.5, (level.lake.end - level.lake.start) * k, H * 0.5);
    ctx.fillStyle = '#2f7a45';
    for (const t of level.trees) ctx.fillRect(t.start * k, H * 0.35, (t.end - t.start) * k, H * 0.25);
    const size = tuning.fire.cellSize;
    fire.cells.forEach((c, i) => {
      const x = (level.fireZone.start + i * size) * k;
      if (c.type === 'house') {
        ctx.fillStyle = c.protection < 1 ? '#555' : '#fff';
        ctx.fillRect(x, H * 0.3, size * k, H * 0.3);
      }
      if (c.intensity > 0) {
        ctx.fillStyle = c.intensity > 2 ? '#ff3b1f' : c.intensity > 1 ? '#ff8a1f' : '#ffc629';
        ctx.fillRect(x, H * (0.6 - 0.15 * c.intensity), size * k + 1, H * 0.15 * c.intensity);
      } else if (c.burnt) {
        ctx.fillStyle = '#2a2018';
        ctx.fillRect(x, H * 0.55, size * k + 1, H * 0.1);
      }
    });
    // Avion : triangle orienté dans le sens du vol.
    const px = flight.x * k;
    const py = H * (0.1 + 0.4 * (flight.y / level.groundY));
    const dir = Math.cos(flight.heading) >= 0 ? 1 : -1;
    ctx.fillStyle = '#ffc629';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + dir * 12, py);
    ctx.lineTo(px - dir * 9, py - 8);
    ctx.lineTo(px - dir * 9, py + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  destroy(): void {
    this.el.innerHTML = '';
    this.el.hidden = true;
  }
}
