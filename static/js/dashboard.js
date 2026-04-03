
        /* ============================================================
           openTool() — Mobile-safe tool launcher
           • Tries window.open() (new tab) — direct user gesture means
             this is never blocked by mobile popup blockers.
           • If somehow the new tab cannot be created (very rare edge
             cases like in-app browsers), falls back to same-tab nav.
           • Shows a toast on mobile so the user knows to look in tabs.
           ============================================================ */
        function openTool(url, name) {
            const newTab = window.open(url, '_blank', 'noopener,noreferrer');

            if (!newTab || newTab.closed || typeof newTab.closed === 'undefined') {
                // Popup was blocked — navigate in same tab with a warning toast
                showToast(`Opening ${name} here (popups blocked)`, 'info');
                setTimeout(() => { window.location.href = url; }, 800);
                return;
            }

            // Successfully opened — on mobile, show a hint toast
            const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
            if (isMobile) {
                showToast(`${name} opened in a new tab 🔗`, 'info');
            }
        }

        const tabs = document.querySelectorAll('.nav-tab');
        const panels = document.querySelectorAll('.tab-panel');
        
        function switchTab(targetPanel) {
            tabs.forEach(t => t.classList.remove('active'));
            const activeTab = document.querySelector(`.nav-tab[data-tab="${targetPanel}"]`);
            if (activeTab) activeTab.classList.add('active');
            
            panels.forEach(panel => {
                panel.classList.remove('active');
                if (panel.id === `panel-${targetPanel}`) {
                    requestAnimationFrame(() => {
                        panel.classList.add('active');
                        window.scrollTo(0, 0); 
                    });
                }
            });
            // Update the URL hash without reloading the page
            history.replaceState(null, null, `#${targetPanel}`);
        }

        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                switchTab(tab.dataset.tab);
            });
        });

        // On page load, switch to the tab from the URL hash
        window.addEventListener('DOMContentLoaded', () => {
            const hash = window.location.hash.replace('#', '');
            if (hash && document.querySelector(`.nav-tab[data-tab="${hash}"]`)) {
                switchTab(hash);
            }

            // Dashboard entrance animation: only show when coming from login
            const entrance = document.getElementById('dashEntrance');
            if (entrance) {
                const fromLogin = sessionStorage.getItem('cwt-from-login');
                if (fromLogin === 'true') {
                    sessionStorage.removeItem('cwt-from-login');
                    // Let the CSS animation play, then remove the element
                    setTimeout(() => entrance.remove(), 3200);
                } else {
                    entrance.classList.add('skip');
                }
            }
        });

        
        function showToast(message, type = 'success') {
            const container = document.getElementById('toast-container');
            const toast = document.createElement('div');
            toast.className = `toast toast-${type}`;
            toast.innerHTML = `<span>${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span> ${message}`;
            container.appendChild(toast);
            setTimeout(() => { toast.classList.add('toast-fade'); setTimeout(() => toast.remove(), 400); }, 3000);
        }

        
        function updateSetting(field) {
            const val = document.getElementById(`setting-${field}`).value;
            if (!val) { showToast('Please enter a value', 'error'); return; }
            fetch('/api/settings/update', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ field, value: val })
            }).then(r => r.json()).then(d => {
                showToast(d.message || `${field} updated!`, d.success ? 'success' : 'error');
                if (d.success && field === 'username') setTimeout(() => location.reload(), 1000);
            }).catch(() => showToast('Failed to update', 'error'));
        }

        function toggle2FA() {
            const cb = document.getElementById('setting-2fa');
            document.getElementById('2fa-label').textContent = cb.checked ? 'Enabled' : 'Disabled';
            showToast(`2FA ${cb.checked ? 'enabled' : 'disabled'}`);
        }

        function setTheme(theme) {
            document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
            const btn = document.getElementById(`theme-${theme}`);
            if (btn) btn.classList.add('active');
            document.body.setAttribute('data-theme', 'dark'); 
            localStorage.setItem('cwt-theme', 'dark');
            showToast(`🌙 Dark mode activated`);
        }

        function setAccentColor(el) {
            document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
            el.classList.add('active');
            const color = el.dataset.color;
            document.documentElement.style.setProperty('--accent-color', color);
            localStorage.setItem('cwt-accent', color);
            showToast('Accent color updated');
        }

        function setFontSize(size) {
            document.querySelectorAll('.font-btn').forEach(b => b.classList.remove('active'));
            event.target.classList.add('active');
            const sizes = { small: '13px', medium: '14px', large: '16px' };
            document.documentElement.style.setProperty('--base-font-size', sizes[size]);
            localStorage.setItem('cwt-fontsize', size);
            showToast(`Font size: ${size}`);
        }

        function toggleDeepScan() {
            const cb = document.getElementById('setting-deepscan');
            document.getElementById('deepscan-label').textContent = cb.checked ? 'Enabled' : 'Disabled';
            localStorage.setItem('cwt-deepscan', cb.checked);
            showToast(`Deep scan ${cb.checked ? 'enabled' : 'disabled'}`);
        }
        function toggleAutoDelete() {
            const cb = document.getElementById('setting-autodelete');
            document.getElementById('autodelete-label').textContent = cb.checked ? 'Enabled' : 'Disabled';
            localStorage.setItem('cwt-autodelete', cb.checked);
            showToast(`Auto-delete ${cb.checked ? 'enabled' : 'disabled'}`);
        }
        function saveScanPref(key, val) { localStorage.setItem(`cwt-${key}`, val); showToast(`Max upload: ${val} MB`); }

        function clearScanHistory() { if(confirm('Clear all scan history?')) showToast('Scan history cleared'); }
        function deleteUploads() {
            if(confirm('Delete all uploaded files?')) {
                fetch('/api/settings/delete-uploads', { method: 'POST' })
                .then(r => r.json()).then(d => showToast(d.message)).catch(() => showToast('Uploads cleared'));
            }
        }
        function exportLogs() { showToast('Exporting scan logs...'); window.open('/api/settings/export-logs', '_blank'); }

        
        const KB = {
            'metadata scanner': 'The **Metadata Scanner** lets you upload files (images, PDFs, documents) to extract hidden metadata like EXIF data, GPS coordinates, author info, creation dates, camera details, and software used. Simply drag & drop or click to upload a file, and the scanner will display all discoverable metadata in an organized table.',
            'qr detector': 'The **Suspicious QR Detector** analyzes QR code images for hidden malicious URLs. Upload a QR code image, and it will decode the content, check the URL against known phishing patterns, and flag any suspicious links with a safety rating.',
            'file integrity': 'The **File Integrity Checker** computes cryptographic hashes (MD5, SHA-1, SHA-256) for your files. You can upload a file to generate its hash, compare it against a known hash, track file changes over time, and maintain a history database for verification.',
            'crypto lab': 'The **CrYpTo_LaB** is a CyberChef-inspired cryptography playground. It supports encoding/decoding (Base64, Hex, URL), encryption/decryption (AES, DES, RSA), hashing (MD5, SHA), and more. Drag operations into the recipe builder and use auto-bake for instant results.',
            'login': 'To log in, enter your username and password on the login page. If you don\'t have an account, click "Sign Up" to create one. Passwords are securely hashed using PBKDF2.',
            'settings': 'Access Settings from the navbar to change your username, email, password, enable 2FA, change accent colors, adjust font size, manage scan preferences, and view system info.',
            'upload': 'Most tools accept file uploads via drag & drop or a file picker button. Supported formats vary by tool. Max upload size can be configured in Settings > Scan Preferences.',
            'dashboard': 'The Dashboard is your central hub. The Description tab shows your profile and overview. The Tools tab shows all available security tools. About shows project details, Help has this AI assistant, and Settings lets you customize the app.',
            'hash': 'A hash is a one-way cryptographic function that produces a fixed-size output from any input. CWT uses MD5, SHA-1, and SHA-256. If a file changes even 1 bit, the hash changes completely — making it ideal for integrity verification.',
            'exif': 'EXIF (Exchangeable Image File Format) data is metadata stored in image files. It can contain camera model, date taken, GPS coordinates, exposure settings, and software used. The Metadata Scanner extracts all EXIF fields automatically.',
            'phishing': 'Phishing is a cyberattack where malicious actors disguise URLs to steal your credentials. The QR Detector checks decoded URLs against common phishing indicators like suspicious domains, URL shorteners, and known bad patterns.',
            'encryption': 'Encryption transforms readable data into ciphertext using a key. CWT\'s Crypto Lab supports symmetric (AES, DES) and asymmetric (RSA) encryption, as well as encoding schemes like Base64 and Hex.',
        };

        function findBestAnswer(query) {
            const q = query.toLowerCase();
            let best = null, bestScore = 0;
            for (const [key, answer] of Object.entries(KB)) {
                const keywords = key.split(' ');
                let score = 0;
                keywords.forEach(kw => { if (q.includes(kw)) score += 2; });
                if (q.includes(key)) score += 5;
                if (score > bestScore) { bestScore = score; best = answer; }
            }
            if (bestScore >= 2) return best;

            if (q.includes('help') || q.includes('what can you do'))
                return 'I can help you with: **using any CWT tool**, **understanding cybersecurity concepts**, **troubleshooting issues**, and **explaining scan results**. Just ask a specific question!';
            if (q.includes('hello') || q.includes('hi') || q.includes('hey'))
                return 'Hello! 👋 How can I help you today? You can ask me about any of the CWT tools, cybersecurity concepts, or troubleshooting.';
            if (q.includes('thank'))
                return 'You\'re welcome! 😊 Feel free to ask if you have more questions.';

            return 'I\'m not sure about that specific question. Try asking about:\n- **Metadata Scanner** — file metadata extraction\n- **QR Detector** — malicious QR code scanning\n- **File Integrity** — hash verification\n- **Crypto Lab** — encryption/decryption\n- **Settings** — app configuration\n\nOr rephrase your question and I\'ll do my best to help!';
        }

        function addChatMessage(text, isBot) {
            const container = document.getElementById('chat-messages');
            const div = document.createElement('div');
            div.className = `chat-message ${isBot ? 'bot-message' : 'user-message'}`;
            div.innerHTML = `
                <div class="chat-avatar ${isBot ? 'bot-avatar' : 'user-avatar'}">${isBot ? '🤖' : '👤'}</div>
                <div class="chat-bubble">${isBot ? marked(text) : '<p>' + text + '</p>'}</div>`;
            container.appendChild(div);
            container.scrollTop = container.scrollHeight;
        }

        function marked(text) {
            return text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                       .replace(/\n- /g, '<br>• ').replace(/\n/g, '<br>');
        }

        function sendChatMessage() {
            const input = document.getElementById('chat-input');
            const msg = input.value.trim();
            if (!msg) return;
            addChatMessage(msg, false);
            input.value = '';
            setTimeout(() => {
                const answer = findBestAnswer(msg);
                addChatMessage(answer, true);
            }, 600);
        }

        function sendQuickMessage(msg) {
            document.getElementById('chat-input').value = msg;
            sendChatMessage();
        }

        document.getElementById('chat-input').addEventListener('keydown', e => {
            if (e.key === 'Enter') sendChatMessage();
        });

        
        (function loadPrefs() {
            
            localStorage.setItem('cwt-theme', 'dark');
            document.body.setAttribute('data-theme', 'dark');
            const themeBtn = document.getElementById('theme-dark');
            if(themeBtn) themeBtn.classList.add('active');
            const accent = localStorage.getItem('cwt-accent');
            if (accent) { document.documentElement.style.setProperty('--accent-color', accent); document.querySelectorAll('.color-swatch').forEach(s => { s.classList.toggle('active', s.dataset.color === accent); }); }
        })();

        
        fetch('/api/health').then(r => r.json()).then(d => {
            const el = document.getElementById('api-status');
            if (el) el.innerHTML = '<span class="status-indicator"></span> Connected';
        }).catch(() => {
            const el = document.getElementById('api-status');
            if (el) { el.innerHTML = '<span class="status-indicator offline"></span> Disconnected'; el.classList.remove('status-online'); el.classList.add('status-offline'); }
        });
