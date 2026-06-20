/*
 * Guided protocol lessons used by the Switchboard animation view.
 * Author: HAMAILI Ahmed-Imad
 */

// The lesson. Each chapter sets up a little scene on the stage and plays a
// narrated animation. Where it matters, the animation is driven by the actual
// protocol engines (the same code the tests cover), so the message goes exactly
// where the real matching or routing logic sends it.

import { MqttBroker } from './engine/mqtt.js';
import { AmqpBroker } from './engine/amqp.js';
import { StompBroker } from './engine/stomp.js';
import { Coap } from './engine/coap.js';
import { bridgeStompToMqtt } from './engine/interop.js';

const collect = () => {
  const events = [];
  return { log: (e) => events.push(e), events };
};

export const chapters = [
  {
    id: 'intro',
    title: 'The big picture',
    blurb: 'Four ways connected devices talk',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('dev', { x: 150, y: 280, label: 'Sensor', sub: 'a connected device', kind: 'client' });
      stage.node('mqtt', { x: 760, y: 110, label: 'MQTT', sub: 'topics & pub/sub', kind: 'mqtt' });
      stage.node('amqp', { x: 760, y: 230, label: 'AMQP', sub: 'exchanges & queues', kind: 'amqp' });
      stage.node('stomp', { x: 760, y: 350, label: 'STOMP', sub: 'simple text frames', kind: 'stomp' });
      stage.node('coap', { x: 760, y: 470, label: 'CoAP', sub: 'tiny REST messages', kind: 'coap' });
      ['mqtt', 'amqp', 'stomp', 'coap'].forEach((k) => stage.edge('dev', k));

      await beat('A connected object — a thermostat, a door sensor, a meter — needs to send its readings somewhere.', 3000);
      await beat('There is no single way to do that. This lab covers four, each with its own trade-offs.', 3000);

      narrate('MQTT — the device publishes to a topic; whoever subscribed to it gets the message.');
      await stage.packet('dev', 'mqtt', { label: 'publish', color: 'mqtt' });
      await wait(700);
      narrate('AMQP — the device sends to an exchange, which routes copies into queues.');
      await stage.packet('dev', 'amqp', { label: 'route', color: 'amqp' });
      await wait(700);
      narrate('STOMP — a plain text protocol you can drive over a raw socket.');
      await stage.packet('dev', 'stomp', { label: 'SEND', color: 'stomp' });
      await wait(700);
      narrate('CoAP — built for tiny, battery-powered devices, modelled on HTTP.');
      await stage.packet('dev', 'coap', { label: 'GET', color: 'coap' });
      await beat('We will take them one at a time. Use Next to move through the lesson.', 3200);
    },
  },

  {
    id: 'mqtt-pubsub',
    title: 'MQTT · publish / subscribe',
    blurb: 'Devices talk through a broker',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('pub', { x: 140, y: 280, label: 'Thermostat', sub: 'publisher', kind: 'client' });
      stage.node('broker', { x: 480, y: 280, label: 'Broker', sub: 'mosquitto', kind: 'mqtt' });
      stage.node('a', { x: 820, y: 165, label: 'Phone app', sub: 'subscribes home/kitchen/#', kind: 'client' });
      stage.node('b', { x: 820, y: 395, label: 'Hall logger', sub: 'subscribes home/hall/#', kind: 'client' });
      stage.edge('pub', 'broker');
      stage.edge('broker', 'a');
      stage.edge('broker', 'b');

      const { log, events } = collect();
      const broker = new MqttBroker(log);
      broker.subscribe('a', 'home/kitchen/#');
      broker.subscribe('b', 'home/hall/#');

      await beat('In MQTT, devices never talk to each other directly. They all connect to a broker in the middle.', 3200);
      await beat('Two apps have subscribed: the phone wants everything under home/kitchen, the logger wants home/hall.', 3400);
      await beat('Now the thermostat publishes a kitchen reading. Watch where the broker sends it.', 3000);

      events.length = 0;
      broker.publish('pub', 'home/kitchen/temperature', '21');
      await stage.packet('pub', 'broker', { label: 'home/kitchen/temperature = 21', color: 'mqtt', duration: 1100 });
      narrate('The broker checks every subscription against the topic of the message.');
      await wait(1100);
      for (const d of events.filter((e) => e.type === 'deliver')) {
        await stage.packet('broker', d.clientId, { label: '21', color: 'mqtt' });
      }
      await beat('Only the kitchen subscriber matched, so only it received the reading. The logger heard nothing.', 3400);
      await beat('That decoupling is the whole idea: the thermostat does not know or care who is listening.', 3200);
    },
  },

  {
    id: 'mqtt-wildcards',
    title: 'MQTT · topics & wildcards',
    blurb: 'How matching actually works',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('pub', { x: 140, y: 280, label: 'Sensors', sub: 'publish various topics', kind: 'client' });
      stage.node('broker', { x: 480, y: 280, label: 'Broker', sub: 'subscriber filter: home/+/temperature', kind: 'mqtt' });
      stage.node('sub', { x: 820, y: 280, label: 'Dashboard', sub: 'home/+/temperature', kind: 'client' });
      stage.edge('pub', 'broker');
      stage.edge('broker', 'sub');

      const { log, events } = collect();
      const broker = new MqttBroker(log);
      broker.subscribe('sub', 'home/+/temperature');

      await beat('Subscriptions can use wildcards. "+" matches exactly one level; "#" matches the rest of the path.', 3400);
      await beat('The dashboard subscribed to home/+/temperature — any room, but only its temperature.', 3200);

      const tries = [
        ['home/kitchen/temperature', '22'],
        ['home/kitchen/light', 'on'],
        ['home/hall/temperature', '18'],
      ];
      for (const [topic, payload] of tries) {
        events.length = 0;
        broker.publish('pub', topic, payload);
        narrate(`Publishing ${topic}`);
        await stage.packet('pub', 'broker', { label: topic, color: 'mqtt', duration: 1050 });
        const hit = events.some((e) => e.type === 'deliver');
        if (hit) {
          await stage.packet('broker', 'sub', { label: payload, color: 'mqtt' });
        } else {
          narrate(`${topic} does not match home/+/temperature — the broker drops it here.`);
          await stage.packet('broker', 'sub', { label: '✕', color: 'system', drop: true });
          await wait(500);
        }
        await wait(700);
      }
      await beat('Two matched, one did not. The "+" matched the room, but "light" is not "temperature".', 3400);
    },
  },

  {
    id: 'mqtt-qos',
    title: 'MQTT · quality of service',
    blurb: 'Trading packets for certainty',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('pub', { x: 220, y: 280, label: 'Publisher', sub: '', kind: 'client' });
      stage.node('broker', { x: 700, y: 280, label: 'Broker', sub: '', kind: 'mqtt' });
      stage.edge('pub', 'broker');

      const { log, events } = collect();
      const broker = new MqttBroker(log);

      const dir = { PUBLISH: ['pub', 'broker'], PUBREL: ['pub', 'broker'], PUBACK: ['broker', 'pub'], PUBREC: ['broker', 'pub'], PUBCOMP: ['broker', 'pub'] };
      const runQos = async (qos) => {
        events.length = 0;
        broker.publish('pub', 'sensors/x', String(qos), qos);
        for (const e of events.filter((x) => x.type === 'qos')) {
          const [from, to] = dir[e.packet];
          await stage.packet(from, to, { label: e.packet, color: 'mqtt', duration: 800 });
          await wait(150);
        }
      };

      await beat('QoS is the delivery guarantee. Higher levels cost more round-trips but promise more.', 3200);

      narrate('QoS 0 — "at most once". Fire and forget, no acknowledgement at all.');
      await stage.packet('pub', 'broker', { label: 'PUBLISH', color: 'mqtt', duration: 800 });
      await wait(1400);

      await beat('QoS 1 — "at least once". The broker sends a PUBACK so the publisher knows it arrived.', 3000);
      await runQos(1);
      await wait(1000);

      await beat('QoS 2 — "exactly once". A four-step handshake rules out duplicates. Watch all four.', 3200);
      await runQos(2);
      await beat('More certainty, more packets. On a constrained network that trade-off really matters.', 3200);
    },
  },

  {
    id: 'mqtt-retained',
    title: 'MQTT · retained messages',
    blurb: 'A message waiting for a latecomer',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('pub', { x: 140, y: 280, label: 'Thermostat', sub: 'publisher', kind: 'client' });
      stage.node('broker', { x: 480, y: 280, label: 'Broker', sub: '', kind: 'mqtt' });
      stage.edge('pub', 'broker');

      const { log, events } = collect();
      const broker = new MqttBroker(log);

      await beat('Normally, if you publish before anyone has subscribed, the message is simply gone.', 3200);
      await beat('The "retain" flag changes that: the broker keeps the last retained value for a topic.', 3200);

      broker.publish('pub', 'home/kitchen/temperature', '22', 0, true);
      await stage.packet('pub', 'broker', { label: 'temperature = 22 (retain)', color: 'mqtt', duration: 1100 });
      stage.badge('broker', 'kept: 22', 'mqtt');
      await beat('Nobody was listening — but the broker stored it. Notice the value held on the broker.', 3200);

      stage.node('late', { x: 820, y: 280, label: 'New app', sub: 'subscribes now', kind: 'client' });
      stage.edge('broker', 'late');
      await wait(400);
      narrate('A new app connects and subscribes to home/kitchen/temperature.');
      await stage.packet('late', 'broker', { label: 'SUBSCRIBE', color: 'mqtt' });

      events.length = 0;
      broker.subscribe('late', 'home/kitchen/temperature');
      await wait(400);
      narrate('Immediately, the broker hands over the retained value — no wait for the next reading.');
      await stage.packet('broker', 'late', { label: '22 (retained)', color: 'mqtt' });
      await beat('That is why a dashboard shows the last known state the instant it connects.', 3200);
    },
  },

  {
    id: 'amqp',
    title: 'AMQP · exchanges & queues',
    blurb: 'Routing, and where messages wait',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('pub', { x: 130, y: 280, label: 'Producer', sub: 'publishes to an exchange', kind: 'client' });
      stage.node('ex', { x: 420, y: 280, label: 'Exchange', sub: 'type: topic', kind: 'amqp' });
      stage.node('q1', { x: 700, y: 165, label: 'kitchen-q', sub: 'binding home.kitchen.*', kind: 'amqp' });
      stage.node('q2', { x: 700, y: 395, label: 'temps-q', sub: 'binding home.#.temperature', kind: 'amqp' });
      stage.node('c', { x: 880, y: 165, label: 'Worker', sub: 'consumer', kind: 'client', w: 120 });
      stage.edge('pub', 'ex');
      stage.edge('ex', 'q1');
      stage.edge('ex', 'q2');
      stage.edge('q1', 'c');

      const { log, events } = collect();
      const broker = new AmqpBroker(log);
      broker.bindQueue('amq.topic', 'kitchen-q', 'home.kitchen.*');
      broker.bindQueue('amq.topic', 'temps-q', 'home.#.temperature');
      const queueNode = { 'kitchen-q': 'q1', 'temps-q': 'q2' };

      await beat('AMQP works differently. The producer does not name a queue — it publishes to an exchange.', 3400);
      await beat('Bindings tell the exchange which queues to copy a message into, based on a routing key.', 3400);
      await beat('Heads up: AMQP wildcards differ from MQTT. "*" is one word, "#" is zero or more, split on dots.', 3600);

      events.length = 0;
      broker.publish('amq.topic', 'home.kitchen.temperature', '30');
      await stage.packet('pub', 'ex', { label: 'home.kitchen.temperature = 30', color: 'amqp', duration: 1100 });
      narrate('Routing key home.kitchen.temperature matches both bindings, so both queues get a copy.');
      await wait(900);
      for (const e of events.filter((x) => x.type === 'enqueue')) {
        await stage.packet('ex', queueNode[e.queue], { label: '30', color: 'amqp' });
        stage.badge(queueNode[e.queue], `${e.depth} waiting`, 'amqp');
      }
      await beat('Here is the key question from the lab: where does a message live before it is read?', 3200);
      await beat('In the queue. It sits there until a consumer takes it — that is what the badges show.', 3400);

      narrate('A worker is consuming from kitchen-q...');
      const before = events.length;
      broker.consume('kitchen-q', 'worker');
      for (const e of events.slice(before).filter((x) => x.type === 'deliver')) {
        await stage.packet('q1', 'c', { label: e.payload, color: 'amqp' });
      }
      stage.badge('q1', '', 'amqp');
      await beat('The queue drained to the worker. temps-q still holds its copy, waiting for its own consumer.', 3400);
    },
  },

  {
    id: 'stomp',
    title: 'STOMP · subscribe & unsubscribe',
    blurb: 'Who gets the next message',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('c', { x: 140, y: 280, label: 'Client C', sub: 'sender', kind: 'client' });
      stage.node('broker', { x: 470, y: 280, label: 'Broker', sub: '/queue/test', kind: 'stomp' });
      stage.node('a', { x: 820, y: 165, label: 'Client A', sub: 'subscribed', kind: 'client' });
      stage.node('b', { x: 820, y: 395, label: 'Client B', sub: 'subscribed', kind: 'client' });
      stage.edge('c', 'broker');
      stage.edge('broker', 'a');
      stage.edge('broker', 'b');

      const { log, events } = collect();
      const broker = new StompBroker(log);
      broker.subscribe('a', '/queue/test', 'A');
      broker.subscribe('b', '/queue/test', 'B');

      await beat('STOMP is deliberately simple: text frames like SUBSCRIBE and SEND over a plain connection.', 3400);
      await beat('Clients A and B have both subscribed to /queue/test. Client C sends a message.', 3200);

      const sendAndShow = async (body) => {
        events.length = 0;
        broker.send('c', '/queue/test', body);
        await stage.packet('c', 'broker', { label: body, color: 'stomp', duration: 1050 });
        await wait(500);
        for (const e of events.filter((x) => x.type === 'message')) {
          await stage.packet('broker', e.clientId, { label: body, color: 'stomp' });
        }
      };

      await sendAndShow('first');
      await beat('Both A and B received it. Now A unsubscribes and leaves the destination.', 3000);

      broker.unsubscribe('A');
      stage.setSub('a', 'unsubscribed');
      stage.flash('a', false);
      await wait(700);

      narrate('Client C sends a second message.');
      await sendAndShow('second');
      await beat('This time only B received it. A is gone, so the broker no longer routes to it.', 3400);
      await beat('STOMP can also batch sends in a transaction and commit them together — or ABORT to discard.', 3400);
    },
  },

  {
    id: 'coap',
    title: 'CoAP · confirmable or not',
    blurb: 'Acknowledgements and retries',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('cli', { x: 220, y: 280, label: 'Sensor', sub: 'CoAP client', kind: 'client' });
      stage.node('srv', { x: 700, y: 280, label: 'Gateway', sub: 'CoAP server', kind: 'coap' });
      stage.edge('cli', 'srv');

      await beat('CoAP is for the smallest devices. It looks like HTTP but runs over tiny UDP datagrams.', 3400);
      await beat('A Confirmable (CON) message must be acknowledged. Watch the ACK come back.', 3000);

      await stage.packet('cli', 'srv', { label: 'CON · POST /temp 30', color: 'coap', duration: 1000 });
      await wait(300);
      await stage.packet('srv', 'cli', { label: 'ACK', color: 'coap', duration: 1000 });
      await beat('Acknowledged. The sender now knows the gateway received the reading.', 3000);

      await beat('A Non-confirmable (NON) message is sent once, with no ACK expected. Cheaper, less certain.', 3200);
      await stage.packet('cli', 'srv', { label: 'NON · POST /light on', color: 'coap', duration: 1000 });
      await wait(1200);

      await beat('And if a confirmable message is lost? The sender waits, then retransmits the same message.', 3400);
      narrate('The first copy never arrives...');
      await stage.packet('cli', 'srv', { label: 'CON', color: 'coap', duration: 1000, drop: true });
      await wait(500);
      narrate('...the ACK timeout fires, so the client sends it again with the same message ID.');
      await stage.packet('cli', 'srv', { label: 'CON (retry)', color: 'coap', duration: 1000 });
      await wait(250);
      await stage.packet('srv', 'cli', { label: 'ACK', color: 'coap', duration: 1000 });
      await beat('That retransmission is how CoAP stays reliable without a heavy TCP connection underneath.', 3400);
    },
  },

  {
    id: 'interop',
    title: 'Crossing protocols',
    blurb: 'One sensor, two protocols',
    async play({ stage, beat, narrate, wait }) {
      stage.reset();
      stage.node('s', { x: 150, y: 380, label: 'STOMP client', sub: 'sends to /topic/home.kitchen.temperature', kind: 'stomp', w: 200 });
      stage.node('broker', { x: 480, y: 280, label: 'Broker + bridge', sub: 'translates addresses', kind: 'interop' });
      stage.node('m', { x: 830, y: 180, label: 'MQTT app', sub: 'subscribes home/kitchen/#', kind: 'mqtt', w: 190 });
      stage.edge('s', 'broker');
      stage.edge('broker', 'm');

      const mqttSubs = [{ clientId: 'm', filter: 'home/kitchen/#' }];

      await beat('Real brokers can bridge protocols. ActiveMQ and RabbitMQ both let an MQTT client and a STOMP client meet.', 3600);
      await beat('The trick is a shared address. Each protocol spells it differently, so the broker translates.', 3400);
      narrate('STOMP /topic/home.kitchen.temperature  ↔  MQTT home/kitchen/temperature');
      await wait(2600);

      await beat('An MQTT app is subscribed to home/kitchen/#. Now a STOMP client sends to the matching destination.', 3400);
      await stage.packet('s', 'broker', { label: '/topic/home.kitchen.temperature = 27', color: 'stomp', duration: 1200 });

      const out = bridgeStompToMqtt(mqttSubs, '/topic/home.kitchen.temperature', '27');
      narrate('The bridge maps the destination to an MQTT topic and forwards it.');
      await wait(900);
      for (const d of out) {
        await stage.packet('broker', 'm', { label: `${d.topic} = ${d.payload}`, color: 'mqtt', duration: 1200 });
      }
      await beat('It arrived at the MQTT subscriber, sent from a STOMP client. That is the ActiveMQ exercise, live.', 3600);
      await beat('That is the tour. Jump back to any chapter to replay it, or open the Sandbox to try MQTT yourself.', 3600);
    },
  },
];
