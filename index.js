const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  allowEIO3: true,
  pingTimeout: 30000,
  pingInterval: 10000
});

let activeRooms = {};

io.on('connection', (socket) => {
  console.log('⚡ Shadow Connected:', socket.id);

  // 1. GROUP JOIN LOGIC
  socket.on('pulse', (data) => {
    const { vibe, color, name } = data;
    const userName = name || 'Stranger';

    if (!activeRooms[vibe]) {
      activeRooms[vibe] = [];
    }

    if (activeRooms[vibe].length >= 5) {
      socket.emit('error-msg', 'This vibe is currently full (Max 5). Try again later!');
      return;
    }

    const newUser = { id: socket.id, name: userName };
    activeRooms[vibe].push(newUser);
    socket.join(vibe);

    console.log(`👤 ${userName} joined ${vibe} (${activeRooms[vibe].length}/5)`);

    io.to(vibe).emit('match-found', {
      partnerName: userName,
      vibe,
      color,
      userCount: activeRooms[vibe].length
    });

    io.to(vibe).emit('receive-message', {
      from: 'system',
      message: `--- ${userName} entered the flow ---`
    });
  });

  // 2. GROUP CHAT LOGIC
  socket.on('send-message', (data) => {
    const { vibe, message } = data;
    
    if (vibe && message) {
      console.log(`💬 Forwarding to ${vibe}: ${message}`);
      
      io.to(vibe).emit('receive-message', {
        from: socket.id, 
        message: message
      });
    }
  });

  // 3. LEAVE & DISCONNECT LOGIC
  const handleLeave = (socket) => {
    for (let vibe in activeRooms) {
      const userIndex = activeRooms[vibe].findIndex(u => u.id === socket.id);
      
      if (userIndex !== -1) {
        const userName = activeRooms[vibe][userIndex].name;
        activeRooms[vibe].splice(userIndex, 1);
        socket.leave(vibe);

        console.log(`🏃 ${userName} left ${vibe}`);

        io.to(vibe).emit('receive-message', {
          from: 'system',
          message: `--- ${userName} left the flow ---`
        });

        io.to(vibe).emit('match-found', {
          userCount: activeRooms[vibe].length
        });

        if (activeRooms[vibe].length === 0) {
          delete activeRooms[vibe];
          console.log(`🗑️ Room ${vibe} closed (Empty)`);
        }
      }
    }
  };

  socket.on('leave-flow', () => handleLeave(socket));
  socket.on('disconnect', () => handleLeave(socket));
});

// --- DEPLOYMENT UPDATE ---
// This tells the server to listen to the port provided by the host (like Render)
// or default to 3001 if you are running it on your own computer.
const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 UMBRA SERVER RUNNING ON PORT ${PORT}`);
});