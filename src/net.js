// Online play between two devices: WebRTC data channel via PeerJS.
// The free PeerJS cloud server only introduces the two browsers; game data then flows
// directly between them (or through PeerJS's TURN relay when a network blocks direct links).
import { Peer } from 'peerjs';

const PREFIX = 'ridgerivals-v2-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L confusion
const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

export class Net {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null;
    this.code = null;
    this.handlers = {};
    this.lastMsg = 0;
    this.beat = null;
  }

  on(type, fn) { this.handlers[type] = fn; }
  emit(type, data) { try { this.handlers[type]?.(data); } catch (e) { console.error(e); } }
  get connected() { return !!this.conn && this.conn.open; }

  // create a room; resolves with the 4-letter code once the signalling server accepts it
  host(tries = 4) {
    this.close();
    this.role = 'host';
    return new Promise((resolve, reject) => {
      const code = makeCode();
      const peer = new Peer(PREFIX + code, { debug: 0 });
      this.peer = peer;
      let opened = false;
      peer.on('open', () => { opened = true; this.code = code; resolve(code); });
      peer.on('connection', (conn) => {
        if (this.conn && this.conn.open) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); }); return; }
        conn.on('open', () => this.attach(conn));
      });
      peer.on('disconnected', () => { if (!this.connected && this.peer === peer) peer.reconnect(); });
      peer.on('error', (e) => {
        if (!opened && e.type === 'unavailable-id' && tries > 0) { peer.destroy(); this.host(tries - 1).then(resolve, reject); return; }
        if (!opened) reject(new Error(friendly(e)));
        else this.emit('error', friendly(e));
      });
    });
  }

  join(rawCode) {
    this.close();
    this.role = 'guest';
    const code = cleanCode(rawCode);
    this.code = code;
    return new Promise((resolve, reject) => {
      if (code.length !== 4) { reject(new Error('Codes are 4 letters.')); return; }
      const peer = new Peer({ debug: 0 });
      this.peer = peer;
      let done = false;
      const fail = (msg) => { if (done) return; done = true; clearTimeout(timer); reject(new Error(msg)); this.close(); };
      const timer = setTimeout(() => fail('Could not reach that game. Check the code, or try the same Wi-Fi.'), 15000);
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', () => { if (done) return; done = true; clearTimeout(timer); this.attach(conn); resolve(code); });
        conn.on('error', () => fail('Connection failed.'));
      });
      peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? `No game with code ${code}.` : friendly(e)));
    });
  }

  attach(conn) {
    this.conn = conn;
    this.lastMsg = performance.now();
    conn.on('data', (msg) => {
      this.lastMsg = performance.now();
      if (msg && typeof msg.t === 'string' && msg.t !== 'ping') this.emit(msg.t, msg);
    });
    conn.on('close', () => this.lost());
    conn.on('error', () => this.lost());
    clearInterval(this.beat);
    this.beat = setInterval(() => {
      this.send({ t: 'ping' });
      // mobile browsers sometimes never fire 'close': treat 9 s of silence as a drop
      if (performance.now() - this.lastMsg > 9000) this.lost();
    }, 1500);
    this.emit('connected');
  }

  lost() {
    if (!this.conn) return;
    this.conn = null;
    clearInterval(this.beat);
    this.emit('close');
  }

  send(msg) {
    if (this.conn && this.conn.open) { try { this.conn.send(msg); } catch { /* channel closing */ } }
  }

  close() {
    clearInterval(this.beat);
    const c = this.conn, p = this.peer;
    this.conn = null; this.peer = null; this.role = null; this.code = null;
    try { c?.close(); } catch { /* */ }
    try { p?.destroy(); } catch { /* */ }
  }
}

function friendly(e) {
  const t = e?.type || '';
  if (t === 'network' || t === 'server-error' || t === 'socket-error') return 'Cannot reach the matchmaking server. Check your internet.';
  if (t === 'browser-incompatible') return 'This browser does not support online play.';
  return e?.message || 'Connection problem.';
}
