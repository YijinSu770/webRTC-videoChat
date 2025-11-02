class StreamDisplay {
    constructor({
        remoteVideoEl,
        canvasEl,
        notificationEl,
        videoTransfer,
    }) {
        this.remoteVideoEl = remoteVideoEl;     // <video id="remote-video">
        this.canvasEl = canvasEl;               // <canvas id="video-canvas">
        this.notificationEl = notificationEl;   // <div id="notification">
        this.videoTransfer = videoTransfer;     // instance of VideoTransfer

        this.isMuted = true;
        this.aiEnabled = false;
        this.isRecording = false;

        this.mediaRecorder = null;
        this.recordChunks = [];

        // attach callbacks so VideoTransfer can push remote stream in
        this.videoTransfer.onRemoteStream((stream) => {
            this._bindRemoteStream(stream);
        });
        this.videoTransfer.onNotify((msg) => {
            this._notify(msg);
        });
    }

    _bindRemoteStream(stream) {
        this.remoteStream = stream;
        this.remoteVideoEl.srcObject = stream;

        // optional autoplay is usually allowed if muted
        this.remoteVideoEl.muted = this.isMuted;
        this.remoteVideoEl.play().catch(err => {
            console.error("Error playing remote video:", err);
            this._notify("Error playing remote video.");
        });

        // prepare AI overlay loop if enabled
        if (this.aiEnabled) {
            this._startAIDrawLoop();
        }

        // prepare recorder for "Record" button
        this._prepareRecorder();
    }

    // === UI actions ===

    toggleMute() {
        this.isMuted = !this.isMuted;
        this.remoteVideoEl.muted = this.isMuted;
        // You also swapped button icons in HTML. That UI code can listen to isMuted.
        return this.isMuted;
    }

    async toggleAI() {
        this.aiEnabled = !this.aiEnabled;
        this.canvasEl.hidden = !this.aiEnabled;
        if (this.aiEnabled) {
            await this._startAIDrawLoop();
        }
        return this.aiEnabled;
    }

    startOrStopRecording() {
        if (!this.isRecording) {
            // start
            this.isRecording = true;
            if (!this.mediaRecorder) {
                this._prepareRecorder();
            }
            if (this.mediaRecorder && this.mediaRecorder.state === 'inactive') {
                this.recordChunks = [];
                this.mediaRecorder.start();
            }
        } else {
            // stop
            this.isRecording = false;
            if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
                this.mediaRecorder.stop();
            }
        }
        return this.isRecording;
    }

    /**
     * Capture single frame from remote video and save/download.
     * Mirror captureAndDownload() 行為。:contentReference[oaicite:24]{index=24}
     */
    async captureSnapshot() {
        const canvas = document.createElement('canvas');
        canvas.width  = this.remoteVideoEl.videoWidth;
        canvas.height = this.remoteVideoEl.videoHeight;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(this.remoteVideoEl, 0, 0, canvas.width, canvas.height);

        return new Promise((resolve) => {
            canvas.toBlob((blob) => {
                // Caller decides: download locally / send to AndroidInterface.saveFile()
                resolve(blob);
            }, 'image/png');
        });
    }

    // === internal helpers ===

    _prepareRecorder() {
        if (!this.remoteStream) return;
        // Your original code recorded incoming stream with MediaRecorder(options).:contentReference[oaicite:25]{index=25}
        const options = { mimeType: 'video/webm; codecs=vp9' };
        this.mediaRecorder = new MediaRecorder(this.remoteStream, options);

        this.mediaRecorder.ondataavailable = (e) => {
            this.recordChunks.push(e.data);
        };

        this.mediaRecorder.onstop = () => {
            const blob = new Blob(this.recordChunks, { type: 'video/webm' });
            // Caller can now save blob:
            // - send to AndroidInterface.saveVideo(base64)
            // - or download with an <a> like in handleDownload() :contentReference[oaicite:26]{index=26}
        };
    }

    async _startAIDrawLoop() {
        // This matches detectAndDraw(model, video, ctx)
        // in你的 monitorWindow.html.:contentReference[oaicite:27]{index=27}
        // We'll lazy-load model once here and then loop.
        const model = await cocoSsd.load();
        const ctx = this.canvasEl.getContext('2d');

        const drawLoop = async () => {
            if (!this.aiEnabled) return; // stop loop if turned off
            // fit canvas to current frame
            ctx.canvas.width  = this.remoteVideoEl.videoWidth;
            ctx.canvas.height = this.remoteVideoEl.videoHeight;

            // draw raw frame
            ctx.drawImage(this.remoteVideoEl, 0, 0, ctx.canvas.width, ctx.canvas.height);

            // run detection (people only, like you did)
            const predictions = await model.detect(this.remoteVideoEl);
            predictions.forEach(pred => {
                if (pred.class === 'person') {
                    ctx.beginPath();
                    ctx.rect(...pred.bbox);
                    ctx.lineWidth   = 2;
                    ctx.strokeStyle = '#FFFF00';
                    ctx.fillStyle   = '#FFFF00';
                    ctx.stroke();
                    ctx.fillText(pred.class,
                        pred.bbox[0],
                        pred.bbox[1] > 10 ? pred.bbox[1] - 5 : 10
                    );
                }
            });

            requestAnimationFrame(drawLoop);
        };

        requestAnimationFrame(drawLoop);
    }

    _notify(message) {
        if (!this.notificationEl) {
            console.log("[StreamDisplay notify]", message);
            return;
        }
        this.notificationEl.innerHTML = message;
        this.notificationEl.hidden = false;
        setTimeout(() => {
            this.notificationEl.hidden = true;
        }, 3000);
    }
}
