import './styles/base.css';
import { startApp } from './app';
import { registerPwa } from './services/pwa';
import { loadData, requestPersistentStorage } from './services/storage';
import { migrate } from './state';

function boot(): void {
  const root = document.getElementById('app');
  if (!root) return;
  let raw: unknown;
  try {
    raw = loadData();
  } catch (e) {
    console.error('Gegevens laden mislukt, we starten met standaardwaarden.', e);
  }
  startApp(root, migrate(raw));
  requestPersistentStorage();
  void registerPwa();
}

boot();
