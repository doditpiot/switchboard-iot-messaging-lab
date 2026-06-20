import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StompBroker } from '../public/engine/stomp.js';

function collector() {
  const events = [];
  return { log: (e) => events.push(e), events };
}

function messagesFor(events, clientId) {
  return events.filter((e) => e.type === 'message' && e.clientId === clientId).map((e) => e.body);
}

// The exact walkthrough from the lab handout.
test('two subscribers, one unsubscribes mid-stream', () => {
  const { log, events } = collector();
  const b = new StompBroker(log);

  b.subscribe('A', '/queue/test', 'sub-A');
  b.subscribe('B', '/queue/test', 'sub-B');

  b.send('C', '/queue/test', 'first');
  assert.deepEqual(messagesFor(events, 'A'), ['first']);
  assert.deepEqual(messagesFor(events, 'B'), ['first']);

  b.unsubscribe('sub-A');
  b.send('C', '/queue/test', 'second');

  assert.deepEqual(messagesFor(events, 'A'), ['first']);          // A no longer receives
  assert.deepEqual(messagesFor(events, 'B'), ['first', 'second']); // B still does
});

test('a committed transaction delivers its messages atomically', () => {
  const { log, events } = collector();
  const b = new StompBroker(log);

  b.subscribe('A', '/topic/x', 'sub-A');
  b.begin('tx1');
  b.send('C', '/topic/x', 'one', 'tx1');
  b.send('C', '/topic/x', 'two', 'tx1');

  assert.deepEqual(messagesFor(events, 'A'), []); // nothing delivered before commit

  b.commit('tx1');
  assert.deepEqual(messagesFor(events, 'A'), ['one', 'two']);
});

test('an aborted transaction delivers nothing', () => {
  const { log, events } = collector();
  const b = new StompBroker(log);

  b.subscribe('A', '/topic/x', 'sub-A');
  b.begin('tx1');
  b.send('C', '/topic/x', 'one', 'tx1');
  b.send('C', '/topic/x', 'two', 'tx1');
  b.abort('tx1');

  assert.deepEqual(messagesFor(events, 'A'), []);
  const abort = events.find((e) => e.type === 'tx-abort');
  assert.equal(abort.dropped, 2);
});
