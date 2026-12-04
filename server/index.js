require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

app.set('io', io);
io.on('connection', (socket) => {
  socket.on('disconnect', () => {});
});
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/batches', require('./routes/batches'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/student', require('./routes/student'));
app.use('/api/mentor', require('./routes/mentor'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString(), app: 'SpireX Foundation Internship Management Portal' }));

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../client/dist/index.html')));
}

const PORT = process.env.PORT || 5000;

initDb().then(() => {
  server.listen(PORT, () => {
    console.log(`\n🚀 Task Management Portal API  →  http://localhost:${PORT}`);
    console.log(`🔌 WebSockets enabled via Socket.IO`);
    console.log(`🔑 Default login: admin@internportal.com / Admin@123\n`);
  });
}).catch(err => { console.error('DB init failed:', err); process.exit(1); });
