// Card rendering shared by the Play and Train tabs (DOM only).
import { BACK_IMAGE, imageUrl, cardLabel, isRed } from './cards.js';

/** <img> of a card from deckofcardsapi.com, replaced by a text card if the image fails to load. */
export function cardEl(card, hidden = false, extraClass = '') {
  const img = document.createElement('img');
  img.className = 'card' + (extraClass ? ' ' + extraClass : '');
  img.src = hidden ? BACK_IMAGE : imageUrl(card);
  img.alt = hidden ? 'Face-down card' : cardLabel(card);
  img.onerror = () => {
    const div = document.createElement('div');
    div.className = 'card text' + (hidden ? ' back' : isRed(card) ? ' red' : '') + (extraClass ? ' ' + extraClass : '');
    div.textContent = hidden ? '' : cardLabel(card);
    div.setAttribute('role', 'img');
    div.setAttribute('aria-label', img.alt);
    img.replaceWith(div);
  };
  return img;
}

/** Warm the browser cache so a timed drill isn't slowed by image downloads. Resolves after `ms` at most. */
export function preloadCards(cards, ms = 2000) {
  const loads = [...new Set(cards.map(imageUrl))].map((src) => new Promise((resolve) => {
    const i = new Image();
    i.onload = i.onerror = resolve;
    i.src = src;
  }));
  return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, ms))]);
}
