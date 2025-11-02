const express = require('express');
const app = express();
const http = require('http');
const socket = require('socket.io');

// Create HTTP server
const httpServer = http.createServer(app).listen(8080, '0.0.0.0', () => {
    console.log('HTTP server is listening on port 8080');
});

// CORS middleware configuration for Express
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*"); // 允許所有來源
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    next();
});

// Static files middleware
app.use(express.static('public'));

// Route to handle the specific GET request
app.get('/UMiDrone/UMiDroneExternalChannel', (req, res) => {
    const { did, person, boat, airplane } = req.query; // 從查詢參數中獲取數據
    console.log(`Received request: did=${did}, person=${person}, boat=${boat}, airplane=${airplane}`);
    
    // 回應給發送端
    res.send(`Received data: did=${did}, person=${person}, boat=${boat}, airplane=${airplane}`);
});

// Initialize Socket.io for the HTTP server
const io = socket(httpServer, {
    cors: {
        origin: "*", // 允許所有來源
        methods: ["GET", "POST"],
        allowedHeaders: ["Origin", "X-Requested-With", "Content-Type", "Accept"],
        credentials: true
    }
});

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('New client connected');

    socket.on('coastal_defense', data => {
        console.log('Received coastal_defense data:', data);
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
        console.log(`Hanging up room: ${data.roomID}`);
        socket.to(data.roomID).emit('user-disconnected', data.peerID);
        socket.leave(data.roomID);
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected');
    });
});
