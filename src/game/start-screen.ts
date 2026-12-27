import { FIRST_PLAYABLE_ISLAND } from '../content/first-playable';
import type { GardenIsland } from '../rules';
import type { GardenSize } from '../content/certified-garden';
import { createCritterIcon } from './critter-art';

export const START_GOAL = 'A little garden, a few new friends.';

export function createStartScreen(onStart: (choice: GardenIsland | GardenSize) => void) {
  const element = document.createElement('section');
  element.className = 'start-screen';
  element.setAttribute('aria-label', 'Start');
  const title = document.createElement('h1');
  title.textContent = 'Moonmoss Garden';
  const goal = document.createElement('p');
  goal.textContent = START_GOAL;
  const listeners: (() => void)[] = [];
  function choice(label: string, value: GardenIsland | GardenSize) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    const start = () => { destroy(); onStart(value); };
    button.addEventListener('click', start);
    listeners.push(() => button.removeEventListener('click', start));
    return button;
  }
  const button = choice('Tutorial', FIRST_PLAYABLE_ISLAND);
  button.className = 'tutorial-choice';
  const sizes = document.createElement('div');
  sizes.className = 'garden-sizes';
  for (const [size, name, visitors, kind] of [
    ['small', 'Small', 4, 'roly-poly'], ['medium', 'Medium', 6, 'axolotl'], ['large', 'Large', 8, 'goat-kid'],
  ] as const) {
    const card = choice(`${name} · ${visitors} visitors`, size);
    card.prepend(createCritterIcon(kind, true));
    sizes.append(card);
  }
  element.append(title, goal, button, sizes);
  function destroy() { listeners.forEach(remove => remove()); element.remove(); }
  return { element, button, destroy };
}
