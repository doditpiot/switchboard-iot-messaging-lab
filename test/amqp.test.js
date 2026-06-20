import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AmqpBroker } from '../public/engine/amqp.js';

function collector() {
  const events = [];
  return { log: (e) => events.push(e), events };
}

test('direct exchange routes only on an exact key', () => {
  const { log, events } = collector();
  const b = new AmqpBroker(log);

  b.bindQueue('amq.direct', 'orders', 'eu');
  b.consume('orders', 'worker');
  b.publish('amq.direct', 'eu', 'order-1');
  b.publish('amq.direct', 'us', 'order-2'); // no binding for 'us'

  const delivered = events.filter((e) => e.type === 'deliver').map((e) => e.payload);
  assert.deepEqual(delivered, ['order-1']);
});

test('topic exchange uses amqp wildcards', () => {
  const { log, events } = collector();
  const b = new AmqpBroker(log);

  b.bindQueue('amq.topic', 'kitchen', 'home.kitchen.*');
  b.consume('kitchen', 'w');
  b.publish('amq.topic', 'home.kitchen.temperature', '30');
  b.publish('amq.topic', 'home.hall.temperature', '18'); // different room

  const delivered = events.filter((e) => e.type === 'deliver').map((e) => e.payload);
  assert.deepEqual(delivered, ['30']);
});

test('fanout ignores the routing key and copies to every bound queue', () => {
  const { log, events } = collector();
  const b = new AmqpBroker(log);

  b.bindQueue('amq.fanout', 'q1', 'ignored');
  b.bindQueue('amq.fanout', 'q2', 'also-ignored');
  b.consume('q1', 'a');
  b.consume('q2', 'b');
  b.publish('amq.fanout', 'whatever', 'broadcast');

  const queues = events.filter((e) => e.type === 'deliver').map((e) => e.queue).sort();
  assert.deepEqual(queues, ['q1', 'q2']);
});

test('a message with no consumer waits in the queue', () => {
  const { log, events } = collector();
  const b = new AmqpBroker(log);

  b.bindQueue('amq.direct', 'pending', 'k');
  b.publish('amq.direct', 'k', 'hold-me'); // no consumer yet

  assert.equal(b.snapshot().queues.find((q) => q.name === 'pending').depth, 1);
  assert.equal(events.filter((e) => e.type === 'deliver').length, 0);

  b.consume('pending', 'late'); // now it drains
  const delivered = events.filter((e) => e.type === 'deliver').map((e) => e.payload);
  assert.deepEqual(delivered, ['hold-me']);
  assert.equal(b.snapshot().queues.find((q) => q.name === 'pending').depth, 0);
});
