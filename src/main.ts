import './styles/main.css';
import { FogbellGame } from './engine/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudLayer = document.getElementById('hud-layer') as HTMLElement | null;

if (!canvas || !hudLayer) {
  throw new Error('Fogbell Town failed to mount: missing #game-canvas or #hud-layer.');
}

const game = new FogbellGame(canvas, hudLayer);
game.start();
