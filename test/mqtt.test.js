import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MqttBroker } from '../public/engine/mqtt.js';

// Small helper: collect every event the broker emits into an array.
function collector() {
  const events = [];
  return { log: (e) => events.push(e), events };
}

test('a late subscriber misses an earlier non-retained message', () => {
  const { log, events } = collector();
  const b = new MqttBroker(log);

  b.publish('pub', 'home/kitchen/temperature', '21'); // nobody listening yet
  b.subscribe('late', 'home/kitchen/temperature');
  b.publish('pub', 'home/kitchen/temperature', '22');

  const delivered = events.filter((e) => e.type === 'deliver' && e.clientId === 'late');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].payload, '22'); // only the message sent after subscribing
});

test('a retained message reaches a subscriber that arrives afterwards', () => {
  const { log, events } = collector();
  const b = new MqttBroker(log);

  b.publish('pub', 'home/kitchen/temperature', '30', 0, true); // retained
  b.subscribe('late', 'home/#');

  const delivered = events.filter((e) => e.type === 'deliver' && e.clientId === 'late');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].payload, '30');
  assert.equal(delivered[0].retained, true);
});

test('an empty retained payload clears the retained message', () => {
  const { log, events } = collector();
  const b = new MqttBroker(log);

  b.publish('pub', 'home/kitchen/light', 'on', 0, true);
  b.publish('pub', 'home/kitchen/light', '', 0, true); // clear it
  b.subscribe('late', 'home/kitchen/light');

  const delivered = events.filter((e) => e.type === 'deliver' && e.clientId === 'late');
  assert.equal(delivered.length, 0);
});

test('qos 1 and qos 2 emit their control packets', () => {
  const { log, events } = collector();
  const b = new MqttBroker(log);

  b.publish('pub', 't', 'x', 1);
  b.publish('pub', 't', 'y', 2);

  const q1 = events.filter((e) => e.type === 'qos' && e.qos === 1).map((e) => e.packet);
  const q2 = events.filter((e) => e.type === 'qos' && e.qos === 2).map((e) => e.packet);

  assert.deepEqual(q1, ['PUBLISH', 'PUBACK']);
  assert.deepEqual(q2, ['PUBLISH', 'PUBREC', 'PUBREL', 'PUBCOMP']);
});

test('unsubscribing stops delivery', () => {
  const { log, events } = collector();
  const b = new MqttBroker(log);

  const sub = b.subscribe('c', 'home/+/temperature');
  b.unsubscribe(sub);
  b.publish('pub', 'home/kitchen/temperature', '25');

  const delivered = events.filter((e) => e.type === 'deliver' && e.clientId === 'c');
  assert.equal(delivered.length, 0);
});
