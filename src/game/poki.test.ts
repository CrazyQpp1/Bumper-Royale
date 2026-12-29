import test from 'node:test';
import assert from 'node:assert/strict';
import { createPokiLifecycle, shouldGameplayBeActive, shouldLoadPokiSdk } from './poki';

test('shouldGameplayBeActive allows tracking only during live uninterrupted play', () => {
  assert.equal(shouldGameplayBeActive('playing', false, false), true);
  assert.equal(shouldGameplayBeActive('title', false, false), false);
  assert.equal(shouldGameplayBeActive('paused', false, false), false);
  assert.equal(shouldGameplayBeActive('gameover', false, false), false);
  assert.equal(shouldGameplayBeActive('playing', true, false), false);
  assert.equal(shouldGameplayBeActive('playing', false, true), false);
});

test('createPokiLifecycle deduplicates consecutive start and stop events', () => {
  const life = createPokiLifecycle();

  assert.equal(life.transitionGameplay(false), 'none');
  assert.equal(life.transitionGameplay(true), 'start');
  assert.equal(life.transitionGameplay(true), 'none');
  assert.equal(life.getState().gameplayActive, true);

  assert.equal(life.transitionGameplay(false), 'stop');
  assert.equal(life.transitionGameplay(false), 'none');
  assert.equal(life.getState().gameplayActive, false);
});

test('createPokiLifecycle prevents overlapping ad breaks', () => {
  const life = createPokiLifecycle();

  assert.equal(life.beginAd(), true);
  assert.equal(life.beginAd(), false);
  assert.equal(life.getState().adInProgress, true);

  life.endAd();
  assert.equal(life.getState().adInProgress, false);
  assert.equal(life.beginAd(), true);
});

test('shouldLoadPokiSdk loads only on Poki hosts, embeds, or ?poki=1 opt-in', () => {
  assert.equal(
    shouldLoadPokiSdk({
      hostname: 'ais-dev-example.asia-east1.run.app',
      referrer: '',
      search: '',
      hasGlobalSdk: false,
    }),
    false
  );
  assert.equal(
    shouldLoadPokiSdk({
      hostname: 'my-own-site.com',
      referrer: 'https://google.com/',
      search: '',
      hasGlobalSdk: false,
    }),
    false
  );
  assert.equal(
    shouldLoadPokiSdk({
      hostname: 'game.poki-gdn.com',
      referrer: '',
      search: '',
      hasGlobalSdk: false,
    }),
    true
  );
  assert.equal(
    shouldLoadPokiSdk({
      hostname: 'my-own-site.com',
      referrer: 'https://poki.com/en/g/bumper-royale',
      search: '',
      hasGlobalSdk: false,
    }),
    true
  );
  assert.equal(
    shouldLoadPokiSdk({
      hostname: 'localhost',
      referrer: '',
      search: '?poki=1',
      hasGlobalSdk: false,
    }),
    true
  );
  assert.equal(
    shouldLoadPokiSdk({
      hostname: 'ais-dev-example.asia-east1.run.app',
      referrer: '',
      search: '',
      hasGlobalSdk: true,
    }),
    true
  );
});
