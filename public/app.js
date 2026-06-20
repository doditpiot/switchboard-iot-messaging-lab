/*
 * Switchboard UI controller.
 * Author: HAMAILI Ahmed-Imad
 */

import { Stage, CANCEL } from './engine/stage.js';
import { chapters } from './lessons.js';
import { MqttBroker } from './engine/mqtt.js';
import { StompBroker } from './engine/stomp.js';
import { amqpMatch } from './engine/topic-match.js';

const SLOTS = [165, 280, 395, 110];
const $ = (id) => document.getElementById(id);

// How the chapters group into the course. Order is real information here, so it
// is shown explicitly: sections with eyebrows, chapters numbered 01..NN.
const SECTIONS = [
  { label: 'Start here', ids: ['intro'] },
  { label: 'MQTT', ids: ['mqtt-pubsub', 'mqtt-wildcards', 'mqtt-qos', 'mqtt-retained'] },
  { label: 'AMQP', ids: ['amqp'] },
  { label: 'STOMP', ids: ['stomp'] },
  { label: 'CoAP', ids: ['coap'] },
  { label: 'Bridging', ids: ['interop'] },
];
const sectionOf = [];
SECTIONS.forEach((s) => s.ids.forEach((id) => { sectionOf[chapters.findIndex((c) => c.id === id)] = s.label; }));

// ---------------------------------------------------------------- lesson mode

const stage = new Stage($('stage'));
const caption = $('caption');
const notes = $('notes');
const chapterList = $('chapter-list');
const eyebrow = $('stage-eyebrow');
const chapterTitle = $('chapter-title');
const progress = $('progress');
const progressBar = $('progress-bar');
const btnPrev = $('btn-prev');
const btnNext = $('btn-next');
const btnReplay = $('btn-replay');

let current = -1;
let signal = { cancelled: true };

function buildChapterList() {
  SECTIONS.forEach((section) => {
    const head = document.createElement('div');
    head.className = 'rail-eyebrow';
    head.textContent = section.label;
    chapterList.appendChild(head);
    section.ids.forEach((id) => {
      const i = chapters.findIndex((c) => c.id === id);
      const item = document.createElement('button');
      item.className = 'chapter';
      item.dataset.i = i;
      const n = String(i + 1).padStart(2, '0');
      item.innerHTML = `<span class="ch-num">${n}</span><span class="ch-text"><b>${chapters[i].title.replace(/^[A-Za-z]+ · /, '')}</b><small>${chapters[i].blurb}</small></span>`;
      item.addEventListener('click', () => play(i));
      chapterList.appendChild(item);
    });
  });
}

function makeCtx(sig) {
  const alive = () => !sig.cancelled;
  const wait = (ms) => new Promise((res, rej) => setTimeout(() => (alive() ? res() : rej(CANCEL)), ms));
  const narrate = (text) => {
    caption.textContent = text;
    const line = document.createElement('div');
    line.className = 'note-line';
    line.textContent = text;
    notes.appendChild(line);
    notes.scrollTop = notes.scrollHeight;
  };
  const beat = async (text, ms = 2400) => { narrate(text); await wait(ms); };
  return { stage, narrate, wait, beat, alive };
}

async function play(i) {
  signal.cancelled = true;
  const sig = (signal = { cancelled: false });
  current = i;

  [...chapterList.querySelectorAll('.chapter')].forEach((c) => c.classList.toggle('active', Number(c.dataset.i) === i));
  eyebrow.textContent = sectionOf[i] || '';
  chapterTitle.textContent = chapters[i].title;
  progress.textContent = `${String(i + 1).padStart(2, '0')} / ${String(chapters.length).padStart(2, '0')}`;
  progressBar.style.width = `${((i + 1) / chapters.length) * 100}%`;
  notes.innerHTML = '';
  caption.textContent = '';
  btnPrev.disabled = i === 0;
  btnNext.disabled = i === chapters.length - 1;
  btnNext.classList.remove('ready');
  stage.alive = () => !sig.cancelled;

  try {
    await chapters[i].play(makeCtx(sig));
    if (!sig.cancelled && i < chapters.length - 1) btnNext.classList.add('ready');
  } catch (err) {
    if (err !== CANCEL) console.error(err);
  }
}

btnPrev.addEventListener('click', () => current > 0 && play(current - 1));
btnNext.addEventListener('click', () => current < chapters.length - 1 && play(current + 1));
btnReplay.addEventListener('click', () => current >= 0 && play(current));

// ---------------------------------------------------------------- sandbox

const sbStage = new Stage($('sb-svg'));
const sbCap = $('sb-caption');
let sbProto = 'mqtt';
let sbSig = { cancelled: true };
let sb = {};

function sbBegin() {
  sbSig.cancelled = true;
  const sig = (sbSig = { cancelled: false });
  sbStage.alive = () => !sig.cancelled;
  sbStage.reset();
}
function sbWait(ms) {
  return new Promise((res, rej) => setTimeout(() => (sbStage.alive() ? res() : rej(CANCEL)), ms));
}
async function sbRun(fn) {
  try { await fn(); } catch (e) { if (e !== CANCEL) console.error(e); }
}

// --- MQTT sandbox ---
function mqInit() {
  sbBegin();
  const evs = [];
  sb = { broker: new MqttBroker((e) => evs.push(e)), evs, n: 0 };
  sbStage.node('pub', { x: 150, y: 280, label: 'You', sub: 'publisher', kind: 'client' });
  sbStage.node('broker', { x: 470, y: 280, label: 'Broker', sub: 'mqtt', kind: 'mqtt' });
  sbCap.textContent = 'Add a subscriber, then publish a topic and watch what matches.';
}
function mqAdd() {
  const filter = $('mq-filter').value.trim();
  if (!filter || sb.n >= 4) return;
  const id = `s${sb.n}`;
  sb.broker.subscribe(id, filter);
  sbStage.node(id, { x: 810, y: SLOTS[sb.n], label: `sub ${sb.n + 1}`, sub: filter, kind: 'client' });
  sbStage.edge('broker', id);
  sb.n++;
  sbCap.textContent = `Subscriber ${sb.n} is listening on ${filter}.`;
}
function mqPub() {
  const topic = $('mq-topic').value.trim();
  const value = $('mq-value').value.trim() || '\u00b7';
  if (!topic) return;
  sb.evs.length = 0;
  sb.broker.publish('pub', topic, value);
  sbRun(async () => {
    await sbStage.packet('pub', 'broker', { label: `${topic} = ${value}`, color: 'mqtt', duration: 1050 });
    const del = sb.evs.filter((e) => e.type === 'deliver');
    if (!del.length) { sbCap.textContent = `${topic} matched no subscriber, so the broker drops it.`; return; }
    for (const d of del) await sbStage.packet('broker', d.clientId, { label: value, color: 'mqtt' });
    sbCap.textContent = `${topic} reached ${del.length} subscriber${del.length === 1 ? '' : 's'}.`;
  });
}

// --- AMQP sandbox (routing via the real amqpMatch; depth tracked locally) ---
function amInit() {
  sbBegin();
  sb = { queues: [] };
  sbStage.node('pub', { x: 130, y: 280, label: 'Producer', sub: 'publisher', kind: 'client' });
  sbStage.node('ex', { x: 430, y: 280, label: 'Exchange', sub: 'amq.topic', kind: 'amqp' });
  sbStage.node('worker', { x: 880, y: 280, label: 'Worker', sub: 'consumer', kind: 'client', w: 124 });
  sbCap.textContent = 'Bind a queue, publish a routing key to fill it, then deliver to drain it.';
}
function amBind() {
  const queue = $('am-queue').value.trim();
  const key = $('am-key').value.trim();
  if (!queue || !key || sb.queues.length >= 3) return;
  if (sb.queues.some((q) => q.queue === queue)) { sbCap.textContent = `Queue ${queue} is already on the board.`; return; }
  const id = `q${sb.queues.length}`;
  sbStage.node(id, { x: 700, y: SLOTS[sb.queues.length], label: queue, sub: key, kind: 'amqp' });
  sbStage.edge('ex', id);
  sbStage.edge(id, 'worker');
  sb.queues.push({ queue, key, id, depth: 0 });
  sbCap.textContent = `Bound ${queue} to ${key}.`;
}
function amPub() {
  const rkey = $('am-rkey').value.trim();
  const value = $('am-value').value.trim() || '\u00b7';
  if (!rkey) return;
  const matched = sb.queues.filter((q) => amqpMatch(q.key, rkey));
  sbRun(async () => {
    await sbStage.packet('pub', 'ex', { label: `${rkey} = ${value}`, color: 'amqp', duration: 1050 });
    if (!matched.length) { sbCap.textContent = `${rkey} matched no binding, so the exchange drops it.`; return; }
    for (const q of matched) {
      await sbStage.packet('ex', q.id, { label: value, color: 'amqp' });
      q.depth++;
      sbStage.badge(q.id, `${q.depth} waiting`, 'amqp');
    }
    sbCap.textContent = `${rkey} was routed to ${matched.length} queue${matched.length === 1 ? '' : 's'}.`;
  });
}
function amDeliver() {
  const ready = sb.queues.filter((q) => q.depth > 0);
  sbRun(async () => {
    if (!ready.length) { sbCap.textContent = 'No messages are waiting. Publish a matching routing key first.'; return; }
    for (const q of ready) {
      while (q.depth > 0) { await sbStage.packet(q.id, 'worker', { label: '↦', color: 'amqp' }); q.depth--; }
      sbStage.badge(q.id, '', 'amqp');
    }
    sbCap.textContent = 'The queues drained to the worker.';
  });
}

// --- STOMP sandbox ---
function stInit() {
  sbBegin();
  const evs = [];
  sb = { broker: new StompBroker((e) => evs.push(e)), evs, n: 0 };
  sbStage.node('snd', { x: 150, y: 280, label: 'Sender', sub: 'client', kind: 'client' });
  sbStage.node('broker', { x: 470, y: 280, label: 'Broker', sub: 'stomp', kind: 'stomp' });
  sbCap.textContent = 'Add subscribers to a destination, then send and watch who receives it.';
}
function stAdd() {
  const dest = $('st-sub').value.trim();
  if (!dest || sb.n >= 4) return;
  const id = `c${sb.n}`;
  sb.broker.subscribe(id, dest, `sub${sb.n}`);
  sbStage.node(id, { x: 810, y: SLOTS[sb.n], label: `sub ${sb.n + 1}`, sub: dest, kind: 'client' });
  sbStage.edge('broker', id);
  sb.n++;
  sbCap.textContent = `Subscriber ${sb.n} is on ${dest}.`;
}
function stSend() {
  const dest = $('st-dest').value.trim();
  const body = $('st-body').value.trim() || '\u00b7';
  if (!dest) return;
  sb.evs.length = 0;
  sb.broker.send('snd', dest, body);
  sbRun(async () => {
    await sbStage.packet('snd', 'broker', { label: body, color: 'stomp', duration: 1050 });
    const msgs = sb.evs.filter((e) => e.type === 'message');
    if (!msgs.length) { sbCap.textContent = `No subscriber is on ${dest}.`; return; }
    for (const m of msgs) await sbStage.packet('broker', m.clientId, { label: body, color: 'stomp' });
    sbCap.textContent = `Delivered to ${msgs.length} subscriber${msgs.length === 1 ? '' : 's'} on ${dest}.`;
  });
}

// --- CoAP sandbox ---
function coInit() {
  sbBegin();
  sb = {};
  sbStage.node('cli', { x: 250, y: 280, label: 'Sensor', sub: 'client', kind: 'client' });
  sbStage.node('srv', { x: 690, y: 280, label: 'Gateway', sub: 'server', kind: 'coap' });
  sbCap.textContent = 'Send a request. Confirmable gets an ACK; lose the first packet to see a retransmit.';
}
function coSend() {
  const path = $('co-path').value.trim() || '/';
  const value = $('co-value').value.trim();
  const type = $('co-type').value;
  const drop = $('co-drop').checked;
  const tail = value ? ` ${value}` : '';
  const con = type === 'CON';
  sbRun(async () => {
    if (con && drop) {
      await sbStage.packet('cli', 'srv', { label: 'CON', color: 'coap', duration: 1000, drop: true });
      sbCap.textContent = 'The first confirmable packet was lost. After a timeout, the client retransmits it.';
      await sbWait(900);
      await sbStage.packet('cli', 'srv', { label: `CON POST ${path}${tail}`, color: 'coap', duration: 1000 });
      await sbWait(250);
      await sbStage.packet('srv', 'cli', { label: 'ACK', color: 'coap', duration: 1000 });
      sbCap.textContent = 'Retransmitted with the same message ID, and acknowledged.';
      return;
    }
    await sbStage.packet('cli', 'srv', { label: `${type} POST ${path}${tail}`, color: 'coap', duration: 1000 });
    if (con) {
      await sbWait(250);
      await sbStage.packet('srv', 'cli', { label: 'ACK', color: 'coap', duration: 1000 });
      sbCap.textContent = 'Confirmable — the gateway acknowledged it.';
    } else {
      sbCap.textContent = 'Non-confirmable — sent once, no acknowledgement expected.';
    }
  });
}

const INIT = { mqtt: mqInit, amqp: amInit, stomp: stInit, coap: coInit };
function selectProto(proto) {
  sbProto = proto;
  ['mqtt', 'amqp', 'stomp', 'coap'].forEach((p) => {
    $(`sb-${p}`).classList.toggle('hidden', p !== proto);
    $(`tab-${p}`).classList.toggle('active', p === proto);
  });
  INIT[proto]();
}

// wire sandbox controls
$('mq-add').addEventListener('click', mqAdd);
$('mq-pub').addEventListener('click', mqPub);
$('mq-reset').addEventListener('click', mqInit);
$('am-bind').addEventListener('click', amBind);
$('am-pub').addEventListener('click', amPub);
$('am-deliver').addEventListener('click', amDeliver);
$('am-reset').addEventListener('click', amInit);
$('st-add').addEventListener('click', stAdd);
$('st-send').addEventListener('click', stSend);
$('st-reset').addEventListener('click', stInit);
$('co-send').addEventListener('click', coSend);
$('co-reset').addEventListener('click', coInit);
['mqtt', 'amqp', 'stomp', 'coap'].forEach((p) => $(`tab-${p}`).addEventListener('click', () => selectProto(p)));

// ---------------------------------------------------------------- mode switch

const lessonView = $('lesson-view');
const sandboxView = $('sandbox-view');
const modeLesson = $('mode-lesson');
const modeSandbox = $('mode-sandbox');
let sandboxReady = false;

function setMode(mode) {
  const lesson = mode === 'lesson';
  lessonView.classList.toggle('hidden', !lesson);
  sandboxView.classList.toggle('hidden', lesson);
  modeLesson.classList.toggle('active', lesson);
  modeSandbox.classList.toggle('active', !lesson);
  if (lesson) {
    sbSig.cancelled = true;
    if (current < 0) play(0);
  } else {
    signal.cancelled = true;
    if (!sandboxReady) { selectProto('mqtt'); sandboxReady = true; }
  }
}
modeLesson.addEventListener('click', () => setMode('lesson'));
modeSandbox.addEventListener('click', () => setMode('sandbox'));

// ---------------------------------------------------------------- start

buildChapterList();
play(0);
