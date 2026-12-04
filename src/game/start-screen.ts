import { QUIET_HOLLOW_CLUE, QUIET_HOLLOW_ISLAND } from '../content/quiet-hollow';
import { FIRST_PLAYABLE_ISLAND } from '../content/first-playable';
import type { GardenIsland } from '../rules';

export const START_GOAL = 'Plant one pod each night for three nights, then see how happy your critters are at dawn.';

/** The plain URL's first screen: title, goal and direct island choices. */
export function createStartScreen(onStart: (island: GardenIsland) => void) {
  const element = document.createElement('section');
  element.className = 'start-screen';
  element.setAttribute('aria-label', 'Start');
  const title = document.createElement('h1');
  title.textContent = 'Moonmoss Garden';
  const goal = document.createElement('p');
  goal.textContent = START_GOAL;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Start Garden';
  const start = () => { destroy(); onStart(FIRST_PLAYABLE_ISLAND); };
  const hollow = document.createElement('button');
  hollow.type = 'button';
  hollow.textContent = 'Start Quiet Hollow';
  const startHollow = () => { destroy(); onStart(QUIET_HOLLOW_ISLAND); };
  hollow.addEventListener('click', startHollow);
  const choices = document.createElement('small');
  choices.textContent = 'Moonmoss Garden · Tutorial';
  const clue = document.createElement('small');
  clue.textContent = `Quiet Hollow: ${QUIET_HOLLOW_CLUE}`;
  button.addEventListener('click', start);
  element.append(title, goal, choices, button, hollow, clue);
  function destroy() { button.removeEventListener('click', start); hollow.removeEventListener('click', startHollow); element.remove(); }
  return { element, button, destroy };
}
