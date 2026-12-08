// Typing on a phone (Tom, 2026-12-04: "the keyboard takes up most of the screen... it's impossible to login").  A phone on
// its side has about 100 px left above its keyboard, and the box being typed in is usually under it.  So on a phone, a tap
// on any text box opens a bar across the top of what is left of the screen: the box's name, a box to type in, and
//
//   Next            where the form has another box to fill (email, then password)
//   <the form's own button: Sign In, Create Game, Add Friend...>   on its last box; Enter does the same
//   Done            puts the keyboard away and changes nothing else
//
// What is typed in the bar goes straight into the page's own box, as if it had been typed there, so no screen needs to
// know about the bar.  Tablets and computers never see it.  (Try it on a computer with ?touch=1 in a short window.)
import { onTouch } from './touch.js';

const TEXT_BOX = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=file]):not([type=hidden]), textarea';
const usable = box => !box.disabled && !box.readOnly && box.getClientRects().length > 0;
const onPhoneNow = () => Math.min(window.innerWidth, window.innerHeight) <= 560;

// (React keeps its own note of a box's value: the value has to be set the browser's way for React to hear the change)
const setValue = (box, value) => {
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(box, value);
  box.dispatchEvent(new Event('input', { bubbles: true }));
};

const nameOf = box => (box.closest('label')?.querySelector('span')?.textContent || box.getAttribute('aria-label') || box.placeholder || '').trim();
const submitOf = form => form?.querySelector('button[type=submit], button:not([type]), input[type=submit]') ?? null;

function start() {
  const bar = document.createElement('div');
  bar.className = 'typing-bar';
  bar.hidden = true;
  bar.innerHTML = `
    <div class="typing-bar__row">
      <label class="typing-bar__name" for="typing-bar-box"></label>
      <input id="typing-bar-box" class="typing-bar__box" />
      <button type="button" class="zr-btn zr-btn--yellow typing-bar__go" tabindex="-1"></button>
      <button type="button" class="zr-btn zr-btn--quiet typing-bar__done" tabindex="-1">Done</button>
    </div>`;
  document.body.appendChild(bar);
  const label = bar.querySelector('.typing-bar__name'), proxy = bar.querySelector('.typing-bar__box');
  const go = bar.querySelector('.typing-bar__go'), done = bar.querySelector('.typing-bar__done');

  let real = null;          // the page's box the bar is typing into
  let closing = false;

  const boxes = () => (real?.form ? [...real.form.querySelectorAll(TEXT_BOX)].filter(usable) : [real]);
  const nextBox = () => { const all = boxes(); return all[all.indexOf(real) + 1] ?? null; };

  // The bar sits over what can be seen of the page (an iPhone slides the page about under its keyboard)
  const place = () => {
    const view = window.visualViewport;
    bar.style.width = `${view ? view.width : window.innerWidth}px`;
    bar.style.height = `${view ? view.height : window.innerHeight}px`;
    bar.style.transform = `translate(${view ? view.offsetLeft : 0}px, ${view ? view.offsetTop : 0}px)`;
  };

  // The yellow button: Next, or the form's own button (greyed while the form's is)
  const buttons = () => {
    if (!real) return;
    const submit = submitOf(real.form);
    if (nextBox()) { go.hidden = false; go.disabled = false; go.textContent = 'Next'; }
    else if (submit) { go.hidden = false; go.disabled = submit.disabled; go.textContent = (submit.textContent || submit.value || 'OK').trim(); }
    else go.hidden = true;
    done.classList.toggle('zr-btn--yellow', go.hidden);
    done.classList.toggle('zr-btn--quiet', !go.hidden);
  };

  const aim = (box) => {
    real = box;
    label.textContent = nameOf(box);
    proxy.type = box.type === 'textarea' ? 'text' : box.type || 'text';
    for (const name of ['maxlength', 'placeholder', 'autocomplete', 'inputmode', 'autocapitalize', 'name']) {
      const value = box.getAttribute(name);
      if (value === null) proxy.removeAttribute(name); else proxy.setAttribute(name, value);
    }
    if (!box.getAttribute('autocapitalize')) proxy.setAttribute('autocapitalize', 'none');
    proxy.setAttribute('autocorrect', 'off');
    proxy.spellcheck = false;
    proxy.setAttribute('aria-label', nameOf(box));
    proxy.value = box.value;
    buttons();
    proxy.setAttribute('enterkeyhint', nextBox() ? 'next' : go.hidden ? 'done' : 'go');
  };

  const open = (box) => {
    aim(box);
    bar.hidden = false;
    place();
    proxy.focus({ preventScroll: true });
    const end = proxy.value.length;
    try { proxy.setSelectionRange(end, end); } catch { /* (an email box has no cursor to place) */ }
  };

  const close = () => {
    if (bar.hidden || closing) return;
    closing = true;
    bar.hidden = true;
    proxy.blur();
    real = null;
    proxy.value = '';          // (a password is not left lying in the bar)
    closing = false;
  };

  // Next box, or the form's button (pressed for the player), or just the keyboard away
  const forward = () => {
    const next = nextBox();
    if (next) { aim(next); return; }
    const form = real?.form, submit = submitOf(form);
    if (submit?.disabled) return;
    close();
    if (submit) submit.click();
    else if (form) form.requestSubmit?.();
  };

  document.addEventListener('focusin', (event) => {
    const box = event.target;
    if (closing || !(box instanceof HTMLElement) || bar.contains(box) || !box.matches(TEXT_BOX) || !usable(box) || !onPhoneNow()) return;
    open(box);
  });

  proxy.addEventListener('input', () => {
    if (!real) return;
    setValue(real, proxy.value);
    // (the page may have its own say on what was typed, and on whether its button can be pressed yet)
    requestAnimationFrame(() => {
      if (!real) return;
      if (real.value !== proxy.value) proxy.value = real.value;
      buttons();
    });
  });
  proxy.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); forward(); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    event.stopPropagation();      // (typing a name is not driving a dog, or working the menus)
  });
  proxy.addEventListener('keyup', event => event.stopPropagation());
  // The keyboard put away by the phone's own key: the bar goes with it (not when a button of the bar took the tap)
  proxy.addEventListener('blur', (event) => {
    if (closing || bar.contains(event.relatedTarget)) return;
    setTimeout(() => { if (!bar.hidden && document.activeElement !== proxy && !bar.contains(document.activeElement)) close(); }, 150);
  });

  // (a tap on a button of the bar must not take the keyboard away from the box)
  for (const button of [go, done]) button.addEventListener('mousedown', event => event.preventDefault());
  go.addEventListener('click', () => { forward(); if (!bar.hidden) proxy.focus({ preventScroll: true }); });
  done.addEventListener('click', close);
  // A tap on the empty part under the bar: done
  bar.addEventListener('click', (event) => { if (event.target === bar) close(); });

  window.visualViewport?.addEventListener('resize', () => { if (!bar.hidden) place(); });
  window.visualViewport?.addEventListener('scroll', () => { if (!bar.hidden) place(); });
  window.addEventListener('resize', () => { if (!bar.hidden) place(); });
}

if (onTouch && typeof document !== 'undefined') {
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}
