import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Coap } from '../public/engine/coap.js';

function collector() {
  const events = [];
  return { log: (e) => events.push(e), events };
}

test('a confirmable request is acknowledged', () => {
  const { log, events } = collector();
  const c = new Coap(log);

  const res = c.request('client', 'server', 'GET', '/temperature', { confirmable: true });

  assert.equal(res.acked, true);
  assert.ok(events.some((e) => e.type === 'ack'));
  // The ACK carries the same token as the request.
  const req = events.find((e) => e.type === 'request');
  const ack = events.find((e) => e.type === 'ack');
  assert.equal(ack.token, req.token);
});

test('a non-confirmable request gets no ack', () => {
  const { log, events } = collector();
  const c = new Coap(log);

  const res = c.request('client', 'server', 'POST', '/light', { confirmable: false, payload: 'on' });

  assert.equal(res.acked, false);
  assert.ok(!events.some((e) => e.type === 'ack'));
});

test('a dropped confirmable message is retransmitted', () => {
  const { log, events } = collector();
  const c = new Coap(log);

  c.request('client', 'server', 'GET', '/temperature', { confirmable: true, dropFirst: true });

  assert.ok(events.some((e) => e.type === 'lost'));
  assert.ok(events.some((e) => e.type === 'retransmit'));
  assert.ok(events.some((e) => e.type === 'ack')); // still acknowledged in the end
});

test('message ids increment', () => {
  const { log } = collector();
  const c = new Coap(log);
  const a = c.request('x', 'y', 'GET', '/a');
  const b = c.request('x', 'y', 'GET', '/b');
  assert.equal(b.mid, a.mid + 1);
});
