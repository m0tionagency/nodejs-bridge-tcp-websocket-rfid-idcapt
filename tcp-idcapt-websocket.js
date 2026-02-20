// index.js
const net = require('net');
const { WebSocketServer } = require('ws');

const TCP_PORT = 1480;
const WS_PORT = 8088;
const STX = 0x02;
const ETX = 0x03;

// --- WebSocket ---
const wss = new WebSocketServer({ port: WS_PORT });
const wsClients = new Set();
wss.on('connection', (ws) => {
  console.log('[WS] Client connecté');
  wsClients.add(ws);
  ws.on('close', () => wsClients.delete(ws));
});

function broadcast(uid) {
  for (const c of wsClients) {
    if (c.readyState === 1) c.send(uid);
  }
}

console.log(`[WS] ws://localhost:${WS_PORT}`);

// --- TCP Server ---
let seq = 0x01;

function buildCmd(cmd, data = []) {
  return Buffer.from([STX, seq++, 0x00, cmd, 1 + data.length, 0x00, ...data, 0x00, ETX]);
}

const tcpServer = net.createServer((socket) => {
  console.log(`[TCP] Lecteur connecté: ${socket.remoteAddress}`);
  let buffer = Buffer.alloc(0);

  // Activer autoread
  socket.write(buildCmd(0x13, [0x01]));

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    while (true) {
      const start = buffer.indexOf(STX);
      if (start === -1) { buffer = Buffer.alloc(0); break; }
      const end = buffer.indexOf(ETX, start);
      if (end === -1) break;

      const frame = buffer.slice(start, end + 1);
      buffer = buffer.slice(end + 1);

      const status = frame[4];
      const data = frame.slice(5, frame.length - 2); // sans BCC et ETX

      if (status === 0x00 && data.length >= 4) {
        const uid = data.toString('hex').toUpperCase();
        console.log(`[RFID] UID: ${uid}`);
        broadcast(uid);
      }
    }
  });

  socket.on('close', () => console.log('[TCP] Déconnecté'));
  socket.on('error', (err) => console.error('[TCP] Erreur:', err.message));
});

tcpServer.listen(TCP_PORT, () => {
  console.log(`[TCP] Écoute sur le port ${TCP_PORT}`);
});