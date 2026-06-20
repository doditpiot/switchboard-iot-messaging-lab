import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mqttToCanonical,
  canonicalToMqtt,
  stompToCanonical,
  canonicalToStomp,
  bridgeMqttToStomp,
  bridgeStompToMqtt,
} from '../public/engine/interop.js';

test('address mapping round-trips between protocols', () => {
  assert.equal(mqttToCanonical('home/kitchen/temperature'), 'home.kitchen.temperature');
  assert.equal(canonicalToMqtt('home.kitchen.temperature'), 'home/kitchen/temperature');
  assert.equal(canonicalToStomp('home.kitchen.temperature'), '/topic/home.kitchen.temperature');
  assert.equal(stompToCanonical('/topic/home.kitchen.temperature'), 'home.kitchen.temperature');
});

test('an mqtt publish bridges to a stomp subscriber on the mapped destination', () => {
  const stompSubs = [
    { clientId: 'S', destination: '/topic/home.kitchen.temperature' },
    { clientId: 'X', destination: '/topic/home.hall.temperature' },
  ];
  const out = bridgeMqttToStomp(stompSubs, 'home/kitchen/temperature', '30');
  assert.equal(out.length, 1);
  assert.equal(out[0].clientId, 'S');
  assert.equal(out[0].body, '30');
});

test('a stomp send bridges to mqtt subscribers whose filter matches', () => {
  const mqttSubs = [
    { clientId: 'M', filter: 'home/kitchen/#' },
    { clientId: 'N', filter: 'home/hall/#' },
  ];
  const out = bridgeStompToMqtt(mqttSubs, '/topic/home.kitchen.temperature', '27');
  assert.equal(out.length, 1);
  assert.equal(out[0].clientId, 'M');
  assert.equal(out[0].topic, 'home/kitchen/temperature');
});
