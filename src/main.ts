import './styles/main.css';
import { Game25D } from './engine/Game25D';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudLayer = document.getElementById('hud-layer') as HTMLElement | null;

if (!canvas || !hudLayer) {
  throw new Error('Fogbell Town failed to mount: missing #game-canvas or #hud-layer.');
}

const game = new Game25D(canvas, hudLayer);
game.start();
