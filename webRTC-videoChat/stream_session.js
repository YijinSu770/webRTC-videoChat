class StreamSession {
    constructor({ roomId, socketServerURL, turnConfig }) {
        this.roomId = roomId;
        this.socketServerURL = socketServerURL;
        this.turnConfig = turnConfig;

        this.peer = null;           // PeerJS instance
        this.peerId = null;
        this.socket = null;         // socket.io client
        this.remoteStream = null;   // incoming MediaStream from the other side
        this.onRemoteStreamCb = null; // callback(remoteStream)
        this.onNotifyCb = null;       // callback(message)
    }

    /**
     * Initialize WebRTC peer and signaling channel.
     * localStream can be null (GCU receiver side) or actual MediaStream (UAV sender side).
     */
    async init(localStream = null) {
        this.localStream = localStream;

        // 1. 建立 PeerJS (封裝了 RTCPeerConnection, ICE, etc.) :contentReference[oaicite:15]{index=15}
        this.peer = new Peer({ config: this.turnConfig });

        // 2. 當 peer 開好，連上 signaling server，並宣告自己加入房間
        this.peer.on('open', (id) => {
            this.peerId = id;
            this._setupSocket(); // after we know peerId
        });

        // 3. 當對方呼叫我 (ex: 接收端被主動撥打 / UAV 端被要求建立回傳)
        //    Creator 端: call.answer(localStream)
        //    Participant 端: call.answer(null) 只聽流
        // 對應 imageCapture.html 與 monitorWindow.html 的 peer.on('call', ...) 區塊。:contentReference[oaicite:16]{index=16} :contentReference[oaicite:17]{index=17}
        this.peer.on('call', (call) => {
            call.answer(this.localStream || null);
            call.on('stream', (remoteStream) => {
                this._setRemoteStream(remoteStream);
            });
            call.on('error', (err) => {
                console.error("Call error:", err);
                this._notify("Call error.");
            });
        });

        this.peer.on('disconnected', () => {
            this.hangup();
        });

        this.peer.on('error', (err) => {
            console.error("Peer error:", err);
            this._notify("Peer error.");
        });
    }

    _setupSocket() {
        this.socket = io(this.socketServerURL);

        // announce join
        this.socket.emit('join', { roomID: this.roomId, peerID: this.peerId });

        // server responds 'ready' / 'user-connected' etc.
        // 對應 server.js 的 join/ready/user-connected 廣播流程。:contentReference[oaicite:18]{index=18}
        this.socket.on('ready', () => {
            this._notify(`Joined room ${this.roomId}`);
        });

        this.socket.on("user-connected", (peerID) => {
            // if we own a localStream, we typically are the "creator" and should call the newcomer
            if (this.localStream) {
                this._callPeer(peerID);
            }
        });

        // signaling: offer/answer/ice_candidate
        // （你的原始碼其實是 PeerJS 幫做大部分 SDP，但保留了 socket.on('offer'...) 等欄位，
        //  這裡先保留 for completeness）
        this.socket.on('offer', async (desc) => {
            if (!this.peer) return;
            await this.peer.setRemoteDescription(new RTCSessionDescription(desc));
            const answer = await this.peer.createAnswer();
            await this.peer.setLocalDescription(answer);
            this.socket.emit('answer', {
                roomID: this.roomId,
                description: this.peer.localDescription
            });
        });

        this.socket.on('answer', async (desc) => {
            if (!this.peer) return;
            await this.peer.setRemoteDescription(new RTCSessionDescription(desc));
        });

        this.socket.on('ice_candidate', async (candidate) => {
            try {
                await this.peer.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (err) {
                console.error("ICE add error:", err);
                this._notify("Error adding ICE candidate.");
            }
        });

        this.socket.on('connect_error', (err) => {
            console.error("Socket connection error:", err);
            this._notify("Socket connection error.");
        });

        // local ICE -> send to room
        this.peer.on('icecandidate', (event) => {
            if (event.candidate) {
                this.socket.emit('ice_candidate', {
                    roomID: this.roomId,
                    candidate: event.candidate
                });
            }
        });
    }

    /**
     * 主動呼叫對方，把本機的視訊串過去。
     * 對應 callPeer(peerID) in both html files.:contentReference[oaicite:19]{index=19} :contentReference[oaicite:20]{index=20}
     */
    _callPeer(peerID) {
        if (!this.localStream) {
            // receiver shouldn't call
            return;
        }
        const call = this.peer.call(peerID, this.localStream, {
            constraints: {
                offerToReceiveAudio: true,
                offerToReceiveVideo: true,
            }
        });
        call.on('stream', (remoteStream) => {
            this._setRemoteStream(remoteStream);
        });
        call.on('error', (err) => {
            console.error("Call error:", err);
            this._notify("Call error.");
        });
    }

    _setRemoteStream(remoteStream) {
        this.remoteStream = remoteStream;
        if (this.onRemoteStreamCb) {
            this.onRemoteStreamCb(remoteStream);
        }
    }

    onRemoteStream(cb) {
        this.onRemoteStreamCb = cb;
    }

    onNotify(cb) {
        this.onNotifyCb = cb;
    }

    _notify(msg) {
        if (this.onNotifyCb) {
            this.onNotifyCb(msg);
        } else {
            console.log("[StreamSession]", msg);
        }
    }

    hangup() {
        if (this.peer) {
            this.peer.disconnect();
            this.peer.destroy();
        }
        if (this.socket) {
            this.socket.emit('hangup', { roomID: this.roomId, peerID: this.peerId });
            this.socket.close();
        }
        this._notify("Call ended");
    }
}
