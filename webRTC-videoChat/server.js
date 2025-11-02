const express = require('express');
const app = express();
const https = require('https');
const fs = require('fs');
const socket = require('socket.io');

// HTTPS options
const options = {
    key: fs.readFileSync('key.pem'),
    cert: fs.readFileSync('cert.pem')
};

// Create HTTPS server
const server = https.createServer(options, app).listen(443);

// CORS middleware configuration for Express
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*"); // 或設定為具體的來源，例如 'http://localhost:8000'
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    next();
});

// Static files middleware
app.use(express.static('public'));

// Initialize Socket.io with CORS settings
const io = socket(server, {
    cors: {
        origin: "*", // 或指定具體來源，例如 'http://localhost:8000'
        methods: ["GET", "POST"],
        allowedHeaders: ["Origin", "X-Requested-With", "Content-Type", "Accept"],
        credentials: true
    }
});

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('User connected');

    socket.on('join', data => {
        socket.join(data.roomID);
        console.log(`Joined room: ${data.roomID}`);
        socket.emit('ready'); // 發送給自己
        socket.to(data.roomID).emit('user-connected', data.peerID);
    });

    socket.on('offer', (room, description) => {
        console.log(`Received offer for room: ${room}`);
        socket.to(room).emit('offer', description);
    });

    socket.on('answer', (room, description) => {
        console.log(`Received answer for room: ${room}`);
        socket.to(room).emit('answer', description);
    });

    socket.on('ice_candidate', (room, candidate) => {
        console.log(`Received ICE candidate for room: ${room}`);
        socket.to(room).emit('ice_candidate', candidate);
    });

    socket.on('hangup', data => {
        socket.to(data.roomID).emit('user-disconnected', data.peerID);
        console.log(`Hanging up room: ${data.roomID}`);
        socket.leave(data.roomID);
    });
});
