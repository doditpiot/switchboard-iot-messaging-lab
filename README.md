# Switchboard

**Author:** HAMAILI Ahmed-Imad

Switchboard is a browser-based lab for understanding how IoT messaging protocols behave. It focuses on the routing logic behind MQTT, AMQP, STOMP and CoAP, then turns each protocol into a small animated scene instead of leaving the behaviour hidden inside a broker or a packet capture.

The project was written as a visual companion to a messaging-protocol lab. In the lab setup, several brokers and clients were used: Mosquitto for MQTT, RabbitMQ for AMQP, ActiveMQ for STOMP/MQTT interop, and CoAP request/response tests. Switchboard keeps the protocol behaviour that matters for learning: topic matching, QoS handshakes, retained messages, AMQP bindings, queues, STOMP subscriptions, transactions, CoAP acknowledgements and simple cross-protocol address mapping.

![Lesson mode screenshot](docs/screenshots/lesson-mqtt-pubsub.png)

## What the project does

The application has two working modes.

**Lesson mode** walks through the protocols chapter by chapter. Each chapter creates a small animated network and explains what is happening while packets move between devices, brokers, queues and consumers.

**Sandbox mode** lets you try the routing rules yourself. You can add MQTT subscribers, bind AMQP queues, send STOMP messages or fire CoAP requests, then watch which node receives the message and why.

![Sandbox mode screenshot](docs/screenshots/sandbox-amqp-routing.png)

## Why this is useful

Messaging protocols are usually demonstrated with logs, CLI clients and broker configuration files. That is useful, but it does not make the internal routing easy to see. For example:

- MQTT topic filters such as `home/+/temperature` and `home/#` are simple once visualised, but easy to misread in logs.
- MQTT QoS 2 uses several packets before delivery is complete.
- AMQP separates exchanges, routing keys and queues, so the message may wait before a consumer receives it.
- STOMP looks simple on the wire, but subscriptions and transactions change when a message is actually delivered.
- CoAP can be confirmable or non-confirmable, which changes the acknowledgement and retransmission behaviour.

Switchboard slows these behaviours down and shows the path of the message.

## Protocols covered

| Protocol | Concepts shown |
| --- | --- |
| MQTT | publish/subscribe, broker routing, topic filters, `+` and `#` wildcards, retained messages, QoS 0/1/2 |
| AMQP | exchanges, queues, bindings, direct/topic/fanout routing, queue storage before consumption |
| STOMP | frames, destinations, subscriptions, unsubscribe behaviour, transactions with commit/abort |
| CoAP | confirmable and non-confirmable messages, ACK packets, lost packet and retransmission |
| Interop | address mapping between MQTT-like topics and STOMP destinations |

## Architecture

![Architecture overview](docs/figures/switchboard-architecture.svg)

The server is intentionally small. It only serves the files in `public/`. The protocol behaviour runs in the browser and is implemented in plain JavaScript modules under `public/engine/`.

```txt
Browser UI
  |
  |-- Lesson controller
  |-- Sandbox controls
  |-- SVG animation stage
  |
Protocol engines
  |-- MQTT broker model
  |-- AMQP exchange / queue model
  |-- STOMP broker model
  |-- CoAP request model
  |-- Interop helpers
  |-- Topic matching helpers
```

The protocol engines do not depend on the DOM. That makes them easy to test with Node's built-in test runner.

## MQTT topic matching

![MQTT topic matching](docs/figures/mqtt-topic-matching.svg)

The MQTT sandbox uses the same matching logic as the lessons:

```txt
filter: home/+/temperature
message topic: home/kitchen/temperature
result: match
```

`+` matches one level only. `#` matches zero or more levels, but only from the place where it appears in the topic filter. The implementation also handles the special MQTT `$` topic rule: a leading wildcard does not automatically match `$SYS/...` topics.

## QoS example

![MQTT QoS packets](docs/figures/mqtt-qos-flow.svg)

The MQTT chapter shows the difference between the three QoS levels:

- **QoS 0** sends a message once without acknowledgement.
- **QoS 1** sends a message and waits for `PUBACK`.
- **QoS 2** uses `PUBLISH`, `PUBREC`, `PUBREL` and `PUBCOMP` so the message is processed exactly once by the receiver.

The goal is not to replace a real broker. The goal is to make the packet sequence easy to follow.

## Project layout

```txt
public/
  index.html          Page layout for the lesson and sandbox views
  app.js              UI state, playback controls and sandbox wiring
  lessons.js          Guided lesson definitions
  styles.css          Application styling
  engine/
    mqtt.js           MQTT broker model: subscriptions, retained messages, QoS events
    amqp.js           AMQP exchange, binding, queue and consumer model
    stomp.js          STOMP destinations, subscriptions and transactions
    coap.js           CoAP requests, acknowledgements and retransmissions
    topic-match.js    MQTT and AMQP topic matching helpers
    interop.js        Protocol address mapping helpers
    stage.js          SVG animation layer

test/                 Unit tests for the protocol engines
server.js             Small static file server
scripts/              Windows and Linux helper scripts
docs/                 Screenshots, diagrams and implementation notes
```

## Run locally

You need Node.js 18 or newer.

```bash
npm install
npm start
```

Then open:

```txt
http://localhost:8080
```

There are no runtime dependencies. `npm install` is still harmless and useful if you want a standard Node workflow.

You can also serve the static files directly:

```bash
cd public
python -m http.server 8080
```

## Windows helper scripts

```bat
scripts\windows\start.bat
scripts\windows\test.bat
```

## Linux helper scripts

```bash
bash scripts/linux/start.sh
bash scripts/linux/test.sh
```

## Docker

```bash
docker build -t switchboard .
docker run --rm -p 8080:8080 switchboard
```

Then open:

```txt
http://localhost:8080
```

## Tests

```bash
npm test
```

The test suite covers the protocol logic:

- MQTT delivery, retained messages and QoS events
- MQTT wildcard matching
- AMQP direct, topic and fanout routing
- AMQP queue storage and delivery
- STOMP subscribe, unsubscribe and transactions
- CoAP confirmable messages and retransmission
- MQTT/STOMP address mapping

Last verified result:

```txt
24 tests passed
```

## Model limits

Switchboard is a protocol model, not a real network stack.

It does not open TCP sockets, connect to Mosquitto, run RabbitMQ or exchange real STOMP/CoAP packets on the wire. That choice is deliberate: a real broker is fast and mostly invisible from the outside. This project keeps the routing rules and packet sequences, then renders them slowly enough to be understood.

For real broker deployment, the same concepts can be tested with Mosquitto, RabbitMQ, ActiveMQ and a CoAP client. This repository focuses on the visual explanation layer.

## Repository notes

The screenshots in this repository come from the application running locally. The PDF or lab material used while building the project is not included; only the useful implementation and explanation material is kept here.

## License

MIT
