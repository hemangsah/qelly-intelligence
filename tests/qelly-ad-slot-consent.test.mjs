import test from 'node:test';
import assert from 'node:assert/strict';
import {mountAdSlots} from '../apps/web/public/assets/qelly-ad-slot.mjs';

test('lazy ads recheck current consent and never request from a removed placement', (t) => {
  const original = new Map();
  const install = (name, value) => {
    if (!original.has(name)) original.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, {configurable: true, writable: true, value});
  };
  t.after(() => {
    for (const [name, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  const appended = [];
  let consent = true;
  let intersect;
  const placement = 'calculator-inline';
  const stage = {innerHTML: ''};
  const slot = {
    dataset: {qellyAdSlot: placement},
    isConnected: true,
    querySelector: () => stage,
  };
  install('document', {
    querySelector: () => null,
    createElement: (tagName) => ({tagName, dataset: {}, addEventListener() {}}),
    head: {append: (element) => appended.push(element)},
  });
  install('window', {IntersectionObserver: true, dispatchEvent() {}});
  install('IntersectionObserver', class {
    constructor(callback) { intersect = callback; }
    observe() {}
    disconnect() {}
  });
  install('localStorage', {getItem: () => JSON.stringify({advertising: consent})});
  install('__QELLY_CONFIG__', {ads: {enabled: true, client: 'test-client', slots: {[placement]: '1'}}});
  install('adsbygoogle', []);
  const root = {querySelectorAll: () => [slot]};
  const scripts = () => appended.filter(({tagName}) => tagName === 'script');

  mountAdSlots(root);
  consent = false;
  intersect([{isIntersecting: true}]);
  assert.equal(slot.dataset.adState, 'consent-required');
  assert.equal(scripts().length, 0);

  delete slot.dataset.qellyAdMounted;
  consent = true;
  mountAdSlots(root);
  slot.isConnected = false;
  intersect([{isIntersecting: true}]);
  assert.equal(scripts().length, 0);

  delete slot.dataset.qellyAdMounted;
  slot.isConnected = true;
  mountAdSlots(root);
  intersect([{isIntersecting: true}]);
  assert.equal(slot.dataset.adState, 'requested');
  assert.equal(scripts().length, 1);
  assert.equal(globalThis.adsbygoogle.length, 1);
});
