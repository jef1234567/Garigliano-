import type { LevelData } from '../config/level';
import { THEMES, type Theme } from '../config/themes';
import { sfx } from '../audio/SfxSynth';
import { canFullscreen, toggleFullscreen } from '../utils/fullscreen';
import { ICONS, starsHtml } from './icons';

// Écrans par-dessus la 3D : titre, carte des mondes, briefing, pause, résultats.

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/** Petit paysage illustré d'un thème (carte des mondes). */
function themeArt(theme: Theme): string {
  const tree = (x: number, s: number): string =>
    theme.trees[0] === 'pine'
      ? `<path d="M${x} ${70 - 30 * s} L${x - 9 * s} 72 L${x + 9 * s} 72 Z" fill="${hex(theme.foliage)}"/>`
      : `<ellipse cx="${x}" cy="${68 - 14 * s}" rx="${10 * s}" ry="${7 * s}" fill="${hex(theme.foliage)}"/><rect x="${x - 1}" y="${68 - 8 * s}" width="2" height="${8 * s}" fill="${hex(theme.trunk)}"/>`;
  return `<svg class="art" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="s${theme.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(theme.skyTop)}"/><stop offset="1" stop-color="${hex(theme.skyHorizon)}"/></linearGradient></defs>
    <rect width="100" height="120" fill="url(#s${theme.id})"/>
    <circle cx="74" cy="${18 + theme.sunElevation * -0.15 + 20}" r="8" fill="${hex(theme.sunColor)}"/>
    ${theme.seaHorizon ? `<rect y="58" width="100" height="62" fill="${hex(theme.water)}"/>` : `<path d="M0 62 L18 40 L32 55 L50 34 L68 52 L84 38 L100 56 L100 120 L0 120 Z" fill="${hex(theme.farColor)}"/>`}
    <rect y="72" width="100" height="48" fill="${hex(theme.grass)}"/>
    <rect y="72" width="38" height="48" fill="${hex(theme.water)}"/>
    ${tree(52, 1)}${tree(64, 1.2)}${tree(78, 0.9)}${tree(90, 1.1)}
    <path d="M12 46 l18 -3 l4 -1 l2 1 l-3 3 l-19 3 z" fill="#ffc629" stroke="#7a1b16" stroke-width="0.6"/>
  </svg>`;
}

export interface TitleActions {
  onPlay: () => void;
  onToggleSound: () => boolean;
}

export function titleScreen(root: HTMLElement, actions: TitleActions): void {
  root.innerHTML = `
    <div class="screen dim">
      <div class="corner left">${canFullscreen() ? `<button class="btn icon secondary" data-act="fs" aria-label="Plein écran">${ICONS.fullscreen}</button>` : ''}</div>
      <div class="corner right"><button class="btn icon secondary" data-act="sound" aria-label="Son">${sfx.isMuted ? ICONS.soundOff : ICONS.soundOn}</button></div>
      <div class="logo"><div class="small">Bombardier d'eau</div><div class="big">Pilote de Canadair</div><div class="stripe"></div></div>
      <div class="title-actions"><button class="btn play" data-act="play">${ICONS.play.replace('<svg', '<svg style="width:0.9em;height:0.9em;vertical-align:-0.1em"')} Jouer</button></div>
      <div class="credits">Écope sur le lac, largue l'eau sur le feu, protège les villages. Si tu vois un vrai feu, préviens un adulte : 18 ou 112.</div>
    </div>`;
  bind(root, 'play', actions.onPlay);
  bind(root, 'fs', () => toggleFullscreen());
  bind(root, 'sound', () => {
    const muted = actions.onToggleSound();
    const btn = root.querySelector('[data-act="sound"]');
    if (btn) btn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
  });
}

export function mapScreen(root: HTMLElement, levels: readonly LevelData[], best: (id: string) => number, onPick: (level: LevelData) => void, onBack: () => void): void {
  root.innerHTML = `
    <div class="screen dim">
      <div class="corner left"><button class="btn icon secondary" data-act="back" aria-label="Retour">${ICONS.back}</button></div>
      <h2 class="screen-title">Choisis ta mission</h2>
      <div class="cards">
        ${levels
          .map(
            (l) => `<button class="card" data-level="${l.id}">${themeArt(THEMES[l.theme])}
              <div class="name">${l.name}<div class="stars">${starsHtml(best(l.id))}</div></div></button>`,
          )
          .join('')}
      </div>
    </div>`;
  bind(root, 'back', onBack);
  root.querySelectorAll<HTMLElement>('[data-level]').forEach((el) =>
    el.addEventListener('pointerup', () => {
      const level = levels.find((l) => l.id === el.dataset['level']);
      sfx.click();
      if (level) onPick(level);
    }),
  );
}

export function briefingScreen(root: HTMLElement, level: LevelData, onGo: () => void, onBack: () => void): void {
  root.innerHTML = `
    <div class="screen dim">
      <div class="corner left"><button class="btn icon secondary" data-act="back" aria-label="Retour">${ICONS.back}</button></div>
      <div class="panel glass">
        <h2 class="screen-title">${level.name}</h2>
        <p>${level.briefing}</p>
        <ul class="objectives">
          <li>${starsHtml(1, 1)} Éteindre toutes les flammes</li>
          <li>${starsHtml(1, 1)} Aucune maison abîmée</li>
          <li>${starsHtml(1, 1)} En ${level.targetSorties} sorties au plus</li>
        </ul>
        <p style="font-size:0.65em;opacity:0.85">Doigt à gauche : monter ou descendre. Rase l'eau pour écoper, puis appuie sur la goutte au-dessus du feu.</p>
        <button class="btn go" data-act="go">Décoller</button>
      </div>
    </div>`;
  bind(root, 'go', onGo);
  bind(root, 'back', onBack);
}

export interface PauseActions {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onToggleSound: () => boolean;
}

export function pauseScreen(root: HTMLElement, actions: PauseActions): void {
  root.innerHTML = `
    <div class="screen dim">
      <div class="panel glass">
        <h2 class="screen-title">Pause</h2>
        <div class="row">
          <button class="btn go" data-act="resume">Reprendre</button>
          <button class="btn secondary" data-act="restart">${ICONS.retry.replace('<svg', '<svg style="width:0.9em;height:0.9em;vertical-align:-0.1em"')} Recommencer</button>
        </div>
        <div class="row">
          <button class="btn secondary" data-act="quit">Carte des missions</button>
          <button class="btn icon secondary" data-act="sound" aria-label="Son">${sfx.isMuted ? ICONS.soundOff : ICONS.soundOn}</button>
        </div>
      </div>
    </div>`;
  bind(root, 'resume', actions.onResume);
  bind(root, 'restart', actions.onRestart);
  bind(root, 'quit', actions.onQuit);
  bind(root, 'sound', () => {
    const muted = actions.onToggleSound();
    const btn = root.querySelector('[data-act="sound"]');
    if (btn) btn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
  });
}

export interface ResultInfo {
  won: boolean;
  stars: number;
  timeS: number;
  sorties: number;
  housesSaved: number;
  housesTotal: number;
}

export function resultsScreen(root: HTMLElement, info: ResultInfo, onRetry: () => void, onMap: () => void, onNext: (() => void) | null): void {
  const minutes = Math.floor(info.timeS / 60);
  const seconds = Math.floor(info.timeS % 60).toString().padStart(2, '0');
  root.innerHTML = `
    <div class="screen dim">
      <div class="panel glass">
        <h2 class="screen-title">${info.won ? 'Feu éteint ! Bravo pilote !' : 'On réessaie ?'}</h2>
        <div class="big-stars">${starsHtml(info.stars)}</div>
        <div class="stats">
          <div><b>${minutes}:${seconds}</b>temps</div>
          <div><b>${info.sorties}</b>sorties</div>
          <div><b>${info.housesSaved}/${info.housesTotal}</b>maisons sauvées</div>
        </div>
        <div class="row">
          <button class="btn secondary" data-act="retry">${ICONS.retry.replace('<svg', '<svg style="width:0.9em;height:0.9em;vertical-align:-0.1em"')} Rejouer</button>
          <button class="btn secondary" data-act="map">Missions</button>
          ${onNext ? '<button class="btn go" data-act="next">Mission suivante</button>' : ''}
        </div>
      </div>
    </div>`;
  root.querySelectorAll<HTMLElement>('.big-stars .star').forEach((star, i) => {
    star.style.animationDelay = `${0.3 + i * 0.3}s`;
    if (i < info.stars) window.setTimeout(() => sfx.star(i), 300 + i * 300);
  });
  bind(root, 'retry', onRetry);
  bind(root, 'map', onMap);
  if (onNext) bind(root, 'next', onNext);
}

function bind(root: HTMLElement, act: string, handler: () => void): void {
  root.querySelector(`[data-act="${act}"]`)?.addEventListener('pointerup', () => {
    sfx.click();
    handler();
  });
}
