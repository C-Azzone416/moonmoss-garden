import { QUIET_HOLLOW_CLUE } from '../content/quiet-hollow';
import { FIRST_PLAYABLE_ISLAND } from '../content/first-playable';
import type { GardenIsland } from '../rules';
import { QUIET_HOLLOW_DEALS, type QuietHollowDeal } from '../content/quiet-hollow-deals';

export const START_GOAL = 'Tutorial: plant one pod each night for three nights, then see how happy your critters are at dawn.';

/** The plain URL's first screen: title, goal and direct island choices. */
export function createStartScreen(onStart: (island: GardenIsland, deal?: QuietHollowDeal) => void) {
  const element = document.createElement('section');
  element.className = 'start-screen';
  element.setAttribute('aria-label', 'Start');
  const title = document.createElement('h1');
  title.textContent = 'Moonmoss Garden';
  const goal = document.createElement('p');
  goal.textContent = START_GOAL;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = FIRST_PLAYABLE_ISLAND.shape.name;
  const start = () => { destroy(); onStart(FIRST_PLAYABLE_ISLAND); };
  const hollow = document.createElement('button');
  hollow.type = 'button';
  hollow.textContent = 'Start Quiet Hollow';
  const label = document.createElement('label');
  label.textContent = 'Quiet Hollow deal ';
  const select = document.createElement('select');
  for (const deal of QUIET_HOLLOW_DEALS) {
    const option = document.createElement('option');
    option.value = deal.id; option.textContent = deal.label;
    select.append(option);
  }
  select.value = 'original';
  label.append(select);
  const startHollow = () => {
    const deal = QUIET_HOLLOW_DEALS.find(candidate => candidate.id === select.value) ?? QUIET_HOLLOW_DEALS[0];
    destroy(); onStart(deal.island, deal);
  };
  hollow.addEventListener('click', startHollow);
  const clue = document.createElement('small');
  clue.textContent = `Quiet Hollow, five nights: ${QUIET_HOLLOW_CLUE}`;
  button.addEventListener('click', start);
  const hollowChoice = document.createElement('div');
  hollowChoice.className = 'quiet-hollow-choice';
  hollowChoice.append(label, hollow);
  element.append(title, goal, button, hollowChoice, clue);
  function destroy() { button.removeEventListener('click', start); hollow.removeEventListener('click', startHollow); element.remove(); }
  return { element, button, destroy };
}
