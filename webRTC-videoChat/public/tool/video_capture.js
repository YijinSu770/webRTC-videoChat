class VideoCapture {
    constructor(constraints = { video: true, audio: true }) {
        this.constraints = constraints;
        this.localStream = null;      // MediaStream from UAV camera
        this.lastFrameMeta = null;    // { timestamp, width, height, fpsGuess, bitrateHint }
        this.mediaRecorder = null;    // for recording onboard if needed
        this.recordChunks = [];
    }

    async initCamera() {
        // Access UAV camera/mic
        this.localStream = await navigator.mediaDevices.getUserMedia(this.constraints);
        // Collect initial metadata
        const track = this.localStream.getVideoTracks()[0];
        const settings = track.getSettings ? track.getSettings() : {};
        this.lastFrameMeta = {
            timestamp: Date.now(),
            width: settings.width,
            height: settings.height,
            frameRate: settings.frameRate,
            bitrateHint: null
        };
        return this.localStream;
    }

    attachToElement(videoEl) {
        // Show local preview on UAV side
        if (!this.localStream) throw new Error("Camera not initialized");
        videoEl.srcObject = this.localStream;
        videoEl.muted = true;
        videoEl.play().catch(err => {
            console.error("Error playing local preview:", err);
        });
    }

    /**
     * Snapshot current frame as PNG.
     * This mirrors captureAndDownload() 行為：畫到 canvas 再輸出，含 timestamp 檔名。:contentReference[oaicite:8]{index=8}
     */
    captureFrame(videoEl) {
        const canvas = document.createElement('canvas');
        canvas.width  = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

        // Return Blob Promise for caller (UAV local save or send)
        return new Promise((resolve) => {
            canvas.toBlob(blob => {
                this.lastFrameMeta.timestamp = Date.now();
                resolve({
                    blob,
                    meta: {
                        timestamp: this.lastFrameMeta.timestamp,
                        width: canvas.width,
                        height: canvas.height
                    }
                });
            }, 'image/png');
        });
    }

    /**
     * Start preparing video recording chunks (similar to captureVideoAndSaveAsMP4()).
     * We keep VP9/webm chunks which can later be saved or uploaded.
     * Recording control maps to Record_stream() 的行為. :contentReference[oaicite:9]{index=9}
     */
    startRecording(mimeType = 'video/webm; codecs=vp9') {
        if (!this.localStream) throw new Error("Camera not initialized");
        this.recordChunks = [];
        this.mediaRecorder = new MediaRecorder(this.localStream, { mimeType });

        this.mediaRecorder.ondataavailable = (e) => {
            this.recordChunks.push(e.data);
        };

        this.mediaRecorder.onstop = () => {
            // Caller can fetch via getRecordedBlob()
        };

        this.mediaRecorder.start();
    }

    stopRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
    }

    getRecordedBlob() {
        if (!this.recordChunks.length) return null;
        // Browser will transcode webm/vp9; caller may rename .mp4 like你目前做的方式
        // （你現有程式用 Blob(..., {type:'video/mp4'}) 包起來再存檔）:contentReference[oaicite:10]{index=10}
        return new Blob(this.recordChunks, { type: 'video/webm' });
    }

    getStream() {
        return this.localStream;
    }

    getFrameMeta() {
        return this.lastFrameMeta;
    }
}
