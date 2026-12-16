import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './ui/style.css';
import * as THREE from 'three';
import { LEVELS } from './config/levels';
import type { LevelData } from './config/level';
import { tuning } from './config/tuning';
import { sfx } from './audio/SfxSynth';
import { GameView } from './render/GameView';
import { buildFallbackCanadair, loadCanadair } from './render/PlaneModel';
import { Stage } from './render/Stage';
import { Hud } from './ui/Hud';
import { briefingScreen, mapScreen, pauseScreen, resultsScreen, titleScreen } from './ui/Screens';
import { enterFullscreen } from './utils/fullscreen';
import { bestStars, isMutedSaved, recordStars, saveMuted } from './utils/save';

// Application : enchaîne titre → missions → briefing → vol → résultats, et fait tourner la boucle 3D.

type State = 'loading' | 'title' | 'map' | 'briefing' | 'playing' | 'paused' | 'ending' | 'results';

/** Fraction gauche de l'écran où le doigt pilote l'altitude. */
const STEER_ZONE = 0.62;

class App {
  private readonly frame = document.getElementById('frame') as HTMLElement;
  private readonly canvas = document.getElementById('scene') as HTMLCanvasElement;
  private readonly hudEl = document.getElementById('hud') as HTMLElement;
  private readonly screens = document.getElementById('screens') as HTMLElement;
  private readonly rotateEl = document.getElementById('rotate') as HTMLElement;
  private readonly stage = new Stage(this.canvas);
  private model: THREE.Object3D = buildFallbackCanadair();
  /** Vrai si le modèle 3D du CL-215 a été trouvé. */
  hasRealModel = false;
  view: GameView | null = null;
  private hud: Hud | null = null;
  private state: State = 'loading';
  level: LevelData = LEVELS[0] as LevelData;
  private lastMs = performance.now();
  private steerPointer: number | null = null;
  private slowSinceMs = 0;

  async start(): Promise<void> {
    sfx.setMuted(isMutedSaved());
    const real = await loadCanadair();
    if (real) {
      this.model = real;
      this.hasRealModel = true;
    }
    this.model.traverse((o) => (o.userData['shared'] = true));
    this.showTitle();
    this.bindInput();
    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    this.onResize();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------- Écrans ----------

  private demo(level: LevelData): void {
    if (this.view?.demo && this.view.level.id === level.id) return;
    this.view?.dispose();
    this.view = new GameView(this.stage, level, this.model, true);
  }

  private showTitle(): void {
    this.state = 'title';
    this.clearHud();
    this.demo(this.level);
    titleScreen(this.screens, {
      onPlay: () => {
        sfx.unlock();
        enterFullscreen();
        this.showMap();
      },
      onToggleSound: () => this.toggleSound(),
    });
  }

  private showMap(): void {
    this.state = 'map';
    this.clearHud();
    this.demo(this.level);
    mapScreen(this.screens, LEVELS, bestStars, (level) => this.showBriefing(level), () => this.showTitle());
  }

  private showBriefing(level: LevelData): void {
    this.level = level;
    this.state = 'briefing';
    this.clearHud();
    this.demo(level);
    briefingScreen(this.screens, level, () => this.play(level), () => this.showMap());
  }

  play(level: LevelData): void {
    this.view?.dispose();
    this.clearHud();
    this.screens.innerHTML = '';
    this.view = new GameView(this.stage, level, this.model, false);
    this.hud = new Hud(this.hudEl, this.view.session, () => this.pause(), () => this.view?.drop());
    this.state = 'playing';
    this.lastMs = performance.now();
  }

  private pause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.steerPointer = null;
    this.view?.setFinger(null);
    sfx.setMuted(true);
    pauseScreen(this.screens, {
      onResume: () => {
        this.screens.innerHTML = '';
        sfx.setMuted(isMutedSaved());
        this.state = 'playing';
        this.lastMs = performance.now();
      },
      onRestart: () => {
        sfx.setMuted(isMutedSaved());
        this.play(this.level);
      },
      onQuit: () => {
        sfx.setMuted(isMutedSaved());
        this.showMap();
      },
      onToggleSound: () => {
        const muted = !isMutedSaved();
        saveMuted(muted);
        return muted;
      },
    });
  }

  private finish(outcome: 'won' | 'lost'): void {
    const view = this.view;
    if (!view) return;
    this.state = 'ending';
    const s = view.session;
    this.hud?.say(outcome === 'won' ? 'Feu éteint !' : 'Le village a brûlé…', outcome === 'won' ? 'info' : 'warn', tuning.scoring.endDelayMs);
    if (outcome === 'won') sfx.win();
    else sfx.retry();
    const stars = outcome === 'won' ? s.stars : 0;
    recordStars(this.level.id, stars);
    const houses = s.fire.cells.filter((c) => c.type === 'house');
    window.setTimeout(() => {
      this.state = 'results';
      this.clearHud();
      const index = LEVELS.findIndex((l) => l.id === this.level.id);
      const next = LEVELS[index + 1];
      resultsScreen(
        this.screens,
        {
          won: outcome === 'won',
          stars,
          timeS: s.clockS,
          sorties: s.sorties,
          housesSaved: houses.filter((h) => h.protection > 0).length,
          housesTotal: houses.length,
        },
        () => this.play(this.level),
        () => this.showMap(),
        next ? () => this.showBriefing(next) : null,
      );
    }, tuning.scoring.endDelayMs);
  }

  private toggleSound(): boolean {
    const muted = !sfx.isMuted;
    sfx.setMuted(muted);
    saveMuted(muted);
    return muted;
  }

  private clearHud(): void {
    this.hud?.destroy();
    this.hud = null;
  }

  // ---------- Commandes ----------

  private bindInput(): void {
    const toFraction = (e: PointerEvent): { x: number; y: number } => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing' || this.steerPointer !== null) return;
      const p = toFraction(e);
      if (p.x > STEER_ZONE) return;
      this.steerPointer = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
      this.view?.setFinger(p.y);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.steerPointer) this.view?.setFinger(toFraction(e).y);
    });
    const release = (e: PointerEvent): void => {
      if (e.pointerId !== this.steerPointer) return;
      this.steerPointer = null;
      this.view?.setFinger(null);
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    // Clavier (ordinateur) : espace = larguer, échap = pause.
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.state === 'playing') this.view?.drop();
      if (e.code === 'Escape' && this.state === 'playing') this.pause();
    });
    // Pas de zoom, de défilement ni de menu contextuel.
    const prevent = (e: Event): void => e.preventDefault();
    for (const type of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) document.addEventListener(type, prevent, { passive: false });
    document.addEventListener('touchmove', prevent, { passive: false });
  }

  // ---------- Boucle ----------

  private onResize(): void {
    const portrait = window.innerHeight > window.innerWidth;
    this.rotateEl.hidden = !portrait;
    if (portrait && this.state === 'playing') this.pause();
    this.view?.resize();
    void this.frame;
  }

  private loop(nowMs: number): void {
    const dt = Math.min((nowMs - this.lastMs) / 1000, 0.1);
    this.lastMs = nowMs;
    const running = this.state === 'playing' || this.state === 'ending' || this.state === 'title' || this.state === 'map' || this.state === 'briefing';
    if (this.view && running) {
      const result = this.view.update(dt);
      if (this.state === 'playing') {
        this.hud?.update();
        if (result.pullUpStarted) this.hud?.say('Remonte !', 'warn');
        if (result.scoop.some((e) => e.type === 'allFull')) this.hud?.say('Soutes pleines !');
        if (result.flight.some((e) => e.type === 'hit')) this.hud?.say('Attention aux arbres !', 'warn');
        if (result.ended) this.finish(result.ended === 'won' ? 'won' : 'lost');
      }
    }
    this.stage.render();
    this.watchPerformance(dt, nowMs);
    requestAnimationFrame((t) => this.loop(t));
  }

  /** Mode économie : moins de pixels si moins de 45 images/s pendant 3 s. */
  private watchPerformance(dt: number, nowMs: number): void {
    if (dt <= 0) return;
    if (1 / dt < 45) {
      if (this.slowSinceMs === 0) this.slowSinceMs = nowMs;
      else if (nowMs - this.slowSinceMs > 3000) this.stage.lowerQuality();
    } else {
      this.slowSinceMs = 0;
    }
  }

  /** Accès pour les tests de bout en bout. */
  get debug(): { state: State; view: GameView | null; hasRealModel: boolean } {
    return { state: this.state, view: this.view, hasRealModel: this.hasRealModel };
  }
}

const app = new App();
(window as unknown as { __canadair: App; __levels: readonly LevelData[] }).__canadair = app;
(window as unknown as { __levels: readonly LevelData[] }).__levels = LEVELS;
void app.start();
