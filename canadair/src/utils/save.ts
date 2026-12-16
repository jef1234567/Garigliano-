// Sauvegarde locale de la progression (meilleures étoiles, son). Non critique : en cas d'erreur, rien n'est perdu
// du jeu en cours, il redevient simplement vierge.

const KEY = 'pilote-de-canadair-v2';

interface SaveData {
  stars: Record<string, number>;
  muted: boolean;
}

function read(): SaveData {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw) as Partial<SaveData>;
      return { stars: data.stars ?? {}, muted: data.muted ?? false };
    }
  } catch {
    // Stockage indisponible ou corrompu : on repart à zéro.
  }
  return { stars: {}, muted: false };
}

function write(data: SaveData): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Sans conséquence pour la partie.
  }
}

export function bestStars(levelId: string): number {
  return read().stars[levelId] ?? 0;
}

export function recordStars(levelId: string, stars: number): void {
  const data = read();
  data.stars[levelId] = Math.max(stars, data.stars[levelId] ?? 0);
  write(data);
}

export function isMutedSaved(): boolean {
  return read().muted;
}

export function saveMuted(muted: boolean): void {
  write({ ...read(), muted });
}
