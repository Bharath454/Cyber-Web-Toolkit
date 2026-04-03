const API_URL = window.location.origin;
let stream = null;
let scanning = false;

function switchTab(tab) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

    event.target.classList.add('active');
    document.getElementById(`${tab}-tab`).classList.add('active');

    if (tab === 'upload') stopCamera();
}

async function startCamera() {
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = document.getElementById('video');
        video.srcObject = stream;

        document.getElementById('videoContainer').style.display = 'block';
        document.getElementById('startBtn').style.display = 'none';
        document.getElementById('stopBtn').style.display = 'block';

        scanning = true;
        scanQRCode();
    } catch (error) {
        showError('Unable to access camera. Please check permissions.');
    }
}

function stopCamera() {
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    scanning = false;
    document.getElementById('videoContainer').style.display = 'none';
    document.getElementById('startBtn').style.display = 'block';
    document.getElementById('stopBtn').style.display = 'none';
}

function scanQRCode() {
    if (!scanning) return;

    const video = document.getElementById('video');
    const canvas = document.getElementById('canvas');
    const context = canvas.getContext('2d');

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);

        if (code) {
            scanning = false;
            stopCamera();
            analyzeURL(code.data);
            return;
        }
    }

    requestAnimationFrame(scanQRCode);
}

const uploadArea = document.getElementById('uploadArea');

uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
});
uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));
uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) processImage(file);
});

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) processImage(file);
}

function processImage(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        
        const preview = document.getElementById('previewImg');
        preview.src = e.target.result;
        document.getElementById('previewContainer').style.display = 'block';

        const img = new Image();
        img.onload = () => {
            const canvas = document.getElementById('canvas');
            const context = canvas.getContext('2d');
            canvas.width = img.width;
            canvas.height = img.height;
            context.drawImage(img, 0, 0);

            const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height);

            if (code) analyzeURL(code.data);
            else showError('No QR code detected in the image. Please try another image.');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

async function analyzeURL(url) {
    document.getElementById('result').innerHTML = '';
    document.getElementById('emptyState').style.display = 'none';
    document.getElementById('loading').style.display = 'block';

    try {
        const response = await fetch(`${API_URL}/qr/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        });

        const data = await response.json();
        document.getElementById('loading').style.display = 'none';
        displayResults(data);
    } catch (error) {
        document.getElementById('loading').style.display = 'none';
        showError('Unable to connect to analysis server. Please make sure the Python server is running.');
    }
}

function displayResults(data) {
    const resultDiv = document.getElementById('result');

    const riskConfig = {
        'safe': { class: 'result-safe', icon: '✅', title: 'Safe URL', badge: 'SAFE' },
        'low': { class: 'result-warning', icon: '⚠️', title: 'Low Risk', badge: 'LOW' },
        'medium': { class: 'result-warning', icon: '⚠️', title: 'Medium Risk', badge: 'MEDIUM' },
        'high': { class: 'result-danger', icon: '🚨', title: 'High Risk — Suspicious!', badge: 'HIGH' },
        'critical': { class: 'result-critical', icon: '🛑', title: 'Critical Risk — DANGEROUS!', badge: 'CRITICAL' }
    };

    const config = riskConfig[data.risk_level] || riskConfig['safe'];

    let html = `
        <div class="result-card ${config.class}">
            <div class="result-header">
                <span class="result-icon">${config.icon}</span>
                <div>
                    <span class="result-title">${config.title}</span>
                    <span class="risk-badge risk-${data.risk_level}">${config.badge}</span>
                </div>
            </div>
            <div class="url-display">
                <strong>URL Found:</strong><br>${escapeHtml(data.url)}
            </div>
    `;

    if (data.threats && data.threats.length > 0) {
        html += '<div class="threat-list"><h3>🔍 Security Issues Detected:</h3>';
        data.threats.forEach(threat => {
            const severity = threat.severity || 'medium';
            html += `
                <div class="threat-item ${severity}">
                    <div class="threat-type">${escapeHtml(threat.type)}</div>
                    <div class="threat-description">${escapeHtml(threat.description)}</div>
                </div>
            `;
        });
        html += '</div>';
    } else {
        html += '<p class="safe-msg">No security threats detected. This URL appears to be safe.</p>';
    }

    if (data.recommendations && data.recommendations.length > 0) {
        html += '<div class="recommendations"><h3>🛡️ Security Recommendations:</h3><ul>';
        data.recommendations.forEach(rec => html += `<li>${escapeHtml(rec)}</li>`);
        html += '</ul></div>';
    }

    html += '</div>';
    resultDiv.innerHTML = html;
}

function showError(message) {
    document.getElementById('emptyState').style.display = 'none';
    const resultDiv = document.getElementById('result');
    resultDiv.innerHTML = `<div class="error-message"><strong>Error:</strong> ${escapeHtml(message)}</div>`;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
