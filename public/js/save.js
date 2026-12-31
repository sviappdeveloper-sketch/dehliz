// Dehliz — kayıt (cihazda, localStorage)
import { START_WEAPONS } from './data.js';
const KEY = 'dehliz-save-v1';
const DEF = () => ({ gold: 150, unlocked: 1, stars: {}, heroes: ['knight'], hero: 'knight', weapons: START_WEAPONS.slice(), loadout: START_WEAPONS.slice(), music: true, sfx: true, races: 0, raceWins: 0, best: {} });
export const Save = {
  d: null,
  load() { try { this.d = { ...DEF(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { this.d = DEF(); } return this.d; },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) {} },
  totalStars() { return Object.values(this.d.stars).reduce((a, b) => a + b, 0); },
};
