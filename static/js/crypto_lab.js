

const operations = [
    { id: 'base64-encode', name: 'Base64 Encode', category: 'Encoding', icon: '📦', desc: 'Encode text to Base64 format', settings: [] },
    { id: 'base64-decode', name: 'Base64 Decode', category: 'Encoding', icon: '📭', desc: 'Decode Base64 encoded text', settings: [] },
    { id: 'hex-encode', name: 'Hex Encode', category: 'Encoding', icon: '🔢', desc: 'Convert text to hexadecimal', settings: [] },
    { id: 'hex-decode', name: 'Hex Decode', category: 'Encoding', icon: '🔣', desc: 'Convert hexadecimal to text', settings: [] },
    { id: 'binary-encode', name: 'Binary Encode', category: 'Encoding', icon: '💾', desc: 'Convert text to binary', settings: [] },
    { id: 'binary-decode', name: 'Binary Decode', category: 'Encoding', icon: '📡', desc: 'Convert binary to text', settings: [] },
    { id: 'url-encode', name: 'URL Encode', category: 'Encoding', icon: '🌐', desc: 'URL encode text', settings: [] },
    { id: 'url-decode', name: 'URL Decode', category: 'Encoding', icon: '🔗', desc: 'URL decode text', settings: [] },
    { id: 'morse-encode', name: 'Morse Encode', category: 'Encoding', icon: '📶', desc: 'Convert text to Morse code', settings: [] },
    { id: 'morse-decode', name: 'Morse Decode', category: 'Encoding', icon: '📻', desc: 'Convert Morse code to text', settings: [] },
    { id: 'caesar', name: 'Caesar Cipher', category: 'Classical Ciphers', icon: '🏛️', desc: 'Shift letters by a fixed number', settings: [{ key: 'shift', label: 'Shift', type: 'range', min: 1, max: 25, default: 3 }] },
    { id: 'caesar-decrypt', name: 'Caesar Decrypt', category: 'Classical Ciphers', icon: '🔓', desc: 'Decrypt Caesar cipher', settings: [{ key: 'shift', label: 'Shift', type: 'range', min: 1, max: 25, default: 3 }] },
    { id: 'rot13', name: 'ROT13', category: 'Classical Ciphers', icon: '🔄', desc: 'Rotate letters by 13 positions', settings: [] },
    { id: 'vigenere-encrypt', name: 'Vigenère Encrypt', category: 'Classical Ciphers', icon: '🗝️', desc: 'Polyalphabetic substitution cipher', settings: [{ key: 'key', label: 'Key', type: 'text', placeholder: 'Enter key…' }] },
    { id: 'vigenere-decrypt', name: 'Vigenère Decrypt', category: 'Classical Ciphers', icon: '🔑', desc: 'Decrypt Vigenère cipher', settings: [{ key: 'key', label: 'Key', type: 'text', placeholder: 'Enter key…' }] },
    { id: 'atbash', name: 'Atbash Cipher', category: 'Classical Ciphers', icon: '🪞', desc: 'Replace letters with their reverse', settings: [] },
    { id: 'xor', name: 'XOR Cipher', category: 'Classical Ciphers', icon: '⊕', desc: 'XOR operation with a key', settings: [{ key: 'key', label: 'Key', type: 'text', placeholder: 'Enter XOR key…' }] },
    { id: 'aes-encrypt', name: 'AES Encrypt', category: 'Modern Encryption', icon: '🔒', desc: 'AES-256-GCM encryption', settings: [{ key: 'password', label: 'Password', type: 'text', placeholder: 'Enter password…' }] },
    { id: 'aes-decrypt', name: 'AES Decrypt', category: 'Modern Encryption', icon: '🔓', desc: 'AES-256-GCM decryption', settings: [{ key: 'password', label: 'Password', type: 'text', placeholder: 'Enter password…' }] },
    { id: 'sha256', name: 'SHA-256', category: 'Hashing', icon: '#️⃣', desc: 'Generate SHA-256 hash', settings: [] },
    { id: 'sha512', name: 'SHA-512', category: 'Hashing', icon: '🔏', desc: 'Generate SHA-512 hash', settings: [] },
    { id: 'md5-like', name: 'MD5 (Simulated)', category: 'Hashing', icon: '🧮', desc: 'Simple hash simulation', settings: [] },
    { id: 'reverse', name: 'Reverse Text', category: 'Text Operations', icon: '↩️', desc: 'Reverse the input text', settings: [] },
    { id: 'uppercase', name: 'Uppercase', category: 'Text Operations', icon: '🔠', desc: 'Convert text to UPPERCASE', settings: [] },
    { id: 'lowercase', name: 'Lowercase', category: 'Text Operations', icon: '🔡', desc: 'Convert text to lowercase', settings: [] },
    { id: 'remove-spaces', name: 'Remove Spaces', category: 'Text Operations', icon: '✂️', desc: 'Remove all whitespace', settings: [] },
    { id: 'char-count', name: 'Character Count', category: 'Text Operations', icon: '📊', desc: 'Count characters, words, lines', settings: [] },
];

const categoryIcons = {
    'Encoding': 'encoding',
    'Classical Ciphers': 'classical',
    'Modern Encryption': 'modern',
    'Hashing': 'hashing',
    'Text Operations': 'text'
};

let selectedCategory = null;
let recipeSteps = []; 
let currentMode = 'recipe'; 
let autoBake = true;
let draggedOpId = null;

const caesarCipher = (text, shift, decrypt = false) => {
    const s = decrypt ? -shift : shift;
    return text.replace(/[a-zA-Z]/g, c => {
        const base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + s + 26) % 26) + base);
    });
};

const morseMap = {
    'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.', 'G': '--.', 'H': '....', 'I': '..', 'J': '.---',
    'K': '-.-', 'L': '.-..', 'M': '--', 'N': '-.', 'O': '---', 'P': '.--.', 'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-',
    'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-', 'Y': '-.--', 'Z': '--..', '0': '-----', '1': '.----', '2': '..---',
    '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', ' ': '/'
};
const reverseMorse = Object.fromEntries(Object.entries(morseMap).map(([k, v]) => [v, k]));

const opFunctions = {
    'base64-encode': (text) => {
        try { return { success: true, output: btoa(unescape(encodeURIComponent(text))) }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'base64-decode': (text) => {
        try { return { success: true, output: decodeURIComponent(escape(atob(text.trim()))) }; }
        catch (e) { return { success: false, error: 'Invalid Base64 string' }; }
    },
    'hex-encode': (text) => {
        try { return { success: true, output: Array.from(text).map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'hex-decode': (text) => {
        try {
            const clean = text.replace(/[^0-9a-fA-F]/g, '');
            if (clean.length % 2 !== 0) return { success: false, error: 'Invalid hex (odd length)' };
            return { success: true, output: clean.match(/.{2}/g).map(b => String.fromCharCode(parseInt(b, 16))).join('') };
        } catch (e) { return { success: false, error: String(e) }; }
    },
    'binary-encode': (text) => {
        try { return { success: true, output: Array.from(text).map(c => c.charCodeAt(0).toString(2).padStart(8, '0')).join(' ') }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'binary-decode': (text) => {
        try {
            const clean = text.replace(/[^01]/g, '');
            return { success: true, output: clean.match(/.{8}/g)?.map(b => String.fromCharCode(parseInt(b, 2))).join('') || '' };
        } catch (e) { return { success: false, error: String(e) }; }
    },
    'url-encode': (text) => {
        try { return { success: true, output: encodeURIComponent(text) }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'url-decode': (text) => {
        try { return { success: true, output: decodeURIComponent(text) }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'morse-encode': (text) => {
        try { return { success: true, output: text.toUpperCase().split('').map(c => morseMap[c] || c).join(' ') }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'morse-decode': (text) => {
        try { return { success: true, output: text.split(' ').map(c => reverseMorse[c] || c).join('') }; }
        catch (e) { return { success: false, error: String(e) }; }
    },
    'caesar': (text, settings) => {
        const shift = parseInt(settings.shift) || 3;
        return { success: true, output: caesarCipher(text, shift, false) };
    },
    'caesar-decrypt': (text, settings) => {
        const shift = parseInt(settings.shift) || 3;
        return { success: true, output: caesarCipher(text, shift, true) };
    },
    'rot13': (text) => ({ success: true, output: caesarCipher(text, 13) }),
    'vigenere-encrypt': (text, settings) => {
        const key = (settings.key || '').toUpperCase().replace(/[^A-Z]/g, '');
        if (!key) return { success: false, error: 'Key is required' };
        let r = '', ki = 0;
        for (const c of text) {
            if (/[a-zA-Z]/.test(c)) {
                const base = c <= 'Z' ? 65 : 97;
                const shift = key.charCodeAt(ki % key.length) - 65;
                r += String.fromCharCode(((c.charCodeAt(0) - base + shift + 26) % 26) + base);
                ki++;
            } else r += c;
        }
        return { success: true, output: r };
    },
    'vigenere-decrypt': (text, settings) => {
        const key = (settings.key || '').toUpperCase().replace(/[^A-Z]/g, '');
        if (!key) return { success: false, error: 'Key is required' };
        let r = '', ki = 0;
        for (const c of text) {
            if (/[a-zA-Z]/.test(c)) {
                const base = c <= 'Z' ? 65 : 97;
                const shift = key.charCodeAt(ki % key.length) - 65;
                r += String.fromCharCode(((c.charCodeAt(0) - base - shift + 26) % 26) + base);
                ki++;
            } else r += c;
        }
        return { success: true, output: r };
    },
    'atbash': (text) => ({
        success: true,
        output: text.replace(/[a-zA-Z]/g, c => {
            const base = c <= 'Z' ? 65 : 97;
            return String.fromCharCode(base + (25 - (c.charCodeAt(0) - base)));
        })
    }),
    'xor': (text, settings) => {
        const key = settings.key || '';
        if (!key) return { success: false, error: 'Key is required' };
        let r = '';
        for (let i = 0; i < text.length; i++) r += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        return { success: true, output: r };
    },
    'aes-encrypt': async (text, settings) => {
        try {
            const pw = settings.password || '';
            if (!pw) return { success: false, error: 'Password is required' };
            const enc = new TextEncoder();
            const data = enc.encode(text);
            const pwKey = await crypto.subtle.digest('SHA-256', enc.encode(pw));
            const key = await crypto.subtle.importKey('raw', pwKey, 'AES-GCM', false, ['encrypt']);
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
            const combined = new Uint8Array(iv.length + encrypted.byteLength);
            combined.set(iv); combined.set(new Uint8Array(encrypted), iv.length);
            return { success: true, output: btoa(String.fromCharCode(...combined)) };
        } catch (e) { return { success: false, error: String(e) }; }
    },
    'aes-decrypt': async (text, settings) => {
        try {
            const pw = settings.password || '';
            if (!pw) return { success: false, error: 'Password is required' };
            const enc = new TextEncoder();
            const combined = Uint8Array.from(atob(text.trim()), c => c.charCodeAt(0));
            const iv = combined.slice(0, 12);
            const encrypted = combined.slice(12);
            const pwKey = await crypto.subtle.digest('SHA-256', enc.encode(pw));
            const key = await crypto.subtle.importKey('raw', pwKey, 'AES-GCM', false, ['decrypt']);
            const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted);
            return { success: true, output: new TextDecoder().decode(decrypted) };
        } catch (e) { return { success: false, error: 'Decryption failed. Invalid password or corrupted data.' }; }
    },
    'sha256': async (text) => {
        try {
            const data = new TextEncoder().encode(text);
            const buf = await crypto.subtle.digest('SHA-256', data);
            return { success: true, output: Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('') };
        } catch (e) { return { success: false, error: String(e) }; }
    },
    'sha512': async (text) => {
        try {
            const data = new TextEncoder().encode(text);
            const buf = await crypto.subtle.digest('SHA-512', data);
            return { success: true, output: Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('') };
        } catch (e) { return { success: false, error: String(e) }; }
    },
    'md5-like': (text) => {
        
        let hash = 0;
        for (let i = 0; i < text.length; i++) {
            const chr = text.charCodeAt(i);
            hash = ((hash << 5) - hash) + chr;
            hash |= 0;
        }
        return { success: true, output: Math.abs(hash).toString(16).padStart(8, '0') };
    },
    'reverse': (text) => ({ success: true, output: text.split('').reverse().join('') }),
    'uppercase': (text) => ({ success: true, output: text.toUpperCase() }),
    'lowercase': (text) => ({ success: true, output: text.toLowerCase() }),
    'remove-spaces': (text) => ({ success: true, output: text.replace(/\s/g, '') }),
    'char-count': (text) => {
        const chars = text.length;
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const lines = text.split('\n').length;
        return { success: true, output: `Characters: ${chars}\nWords: ${words}\nLines: ${lines}\nBytes: ${new TextEncoder().encode(text).length}` };
    },
};

function renderCategoryTabs() {
    const cats = [...new Set(operations.map(o => o.category))];
    let html = `<button class="cat-tab ${!selectedCategory ? 'active' : ''}" onclick="filterCategory(null)">All</button>`;
    cats.forEach(c => {
        html += `<button class="cat-tab ${selectedCategory === c ? 'active' : ''}" onclick="filterCategory('${c}')">${c}</button>`;
    });
    document.getElementById('categoryTabs').innerHTML = html;
}

function renderOps() {
    const search = document.getElementById('searchInput').value.toLowerCase();
    let filtered = operations;
    if (selectedCategory) filtered = filtered.filter(o => o.category === selectedCategory);
    if (search) filtered = filtered.filter(o => o.name.toLowerCase().includes(search) || o.desc.toLowerCase().includes(search));

    
    const groups = {};
    filtered.forEach(o => {
        if (!groups[o.category]) groups[o.category] = [];
        groups[o.category].push(o);
    });

    let html = '';
    for (const [cat, ops] of Object.entries(groups)) {
        html += `<div class="ops-category-label">${cat}</div>`;
        ops.forEach(o => {
            const iconClass = categoryIcons[o.category] || 'encoding';
            html += `
            <button class="op-item" draggable="true"
                data-op-id="${o.id}"
                ondragstart="handleOpDragStart(event, '${o.id}')"
                ondragend="handleOpDragEnd(event)"
                onclick="handleOpClick('${o.id}')"
                title="${o.desc}">
                <div class="op-icon ${iconClass}">${o.icon}</div>
                <div class="op-info">
                    <div class="op-name">${o.name}</div>
                    <div class="op-desc">${o.desc}</div>
                </div>
                <span class="op-drag-handle">⠿</span>
            </button>`;
        });
    }
    document.getElementById('opsList').innerHTML = html;
}

function filterCategory(cat) {
    selectedCategory = cat;
    renderCategoryTabs();
    renderOps();
}

function handleOpDragStart(e, opId) {
    draggedOpId = opId;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', opId);
}

function handleOpDragEnd(e) {
    e.target.classList.remove('dragging');
    draggedOpId = null;
}

function handleRecipeDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    document.getElementById('recipeDropZone').classList.add('drag-over');
}

function handleRecipeDragLeave(e) {
    document.getElementById('recipeDropZone').classList.remove('drag-over');
}

function handleRecipeDrop(e) {
    e.preventDefault();
    document.getElementById('recipeDropZone').classList.remove('drag-over');
    const opId = e.dataTransfer.getData('text/plain');
    if (!opId) return;
    addRecipeStep(opId);
}

function addRecipeStep(opId) {
    const op = operations.find(o => o.id === opId);
    if (!op) return;

    const step = { opId, settings: {} };
    op.settings.forEach(s => {
        step.settings[s.key] = s.default !== undefined ? s.default : '';
    });
    recipeSteps.push(step);
    renderRecipe();
    if (autoBake) bakeRecipe();
}

function removeRecipeStep(index) {
    recipeSteps.splice(index, 1);
    renderRecipe();
    if (autoBake) bakeRecipe();
}

function clearRecipe() {
    recipeSteps = [];
    renderRecipe();
    document.getElementById('outputText').value = '';
    updateOutputSize();
    setStatus('ready', 'Ready');
}

function renderRecipe() {
    const zone = document.getElementById('recipeDropZone');
    const emptyEl = document.getElementById('recipeEmpty');

    if (recipeSteps.length === 0) {
        emptyEl.style.display = 'flex';
        
        zone.querySelectorAll('.recipe-step').forEach(el => el.remove());
        return;
    }
    emptyEl.style.display = 'none';

    let html = '';
    recipeSteps.forEach((step, i) => {
        const op = operations.find(o => o.id === step.opId);
        if (!op) return;

        let settingsHtml = '';
        op.settings.forEach(s => {
            if (s.type === 'range') {
                const val = step.settings[s.key] ?? s.default;
                settingsHtml += `
                <div class="step-setting">
                    <label>${s.label}: <span class="range-val" id="rangeVal_${i}_${s.key}">${val}</span></label>
                    <input type="range" min="${s.min}" max="${s.max}" value="${val}"
                        oninput="updateStepSetting(${i},'${s.key}',this.value); document.getElementById('rangeVal_${i}_${s.key}').textContent=this.value;">
                </div>`;
            } else {
                const val = step.settings[s.key] || '';
                settingsHtml += `
                <div class="step-setting">
                    <label>${s.label}</label>
                    <input type="text" value="${val}" placeholder="${s.placeholder || ''}"
                        oninput="updateStepSetting(${i},'${s.key}',this.value)">
                </div>`;
            }
        });

        const hasSettings = op.settings.length > 0;
        html += `
        <div class="recipe-step">
            <div class="recipe-step-header" onclick="toggleStepBody(${i})">
                <span class="step-num">${i + 1}</span>
                <span class="step-name">${op.icon} ${op.name}</span>
                ${hasSettings ? `<button class="step-toggle expanded" id="stepToggle_${i}">▾</button>` : ''}
                <button class="step-remove" onclick="event.stopPropagation(); removeRecipeStep(${i})">✕</button>
            </div>
            ${hasSettings ? `<div class="recipe-step-body" id="stepBody_${i}">${settingsHtml}</div>` : ''}
        </div>`;
    });

    
    zone.querySelectorAll('.recipe-step').forEach(el => el.remove());
    zone.insertAdjacentHTML('beforeend', html);
}

function toggleStepBody(index) {
    const body = document.getElementById(`stepBody_${index}`);
    const toggle = document.getElementById(`stepToggle_${index}`);
    if (!body) return;
    body.classList.toggle('hidden');
    if (toggle) toggle.classList.toggle('expanded');
}

function updateStepSetting(index, key, value) {
    if (recipeSteps[index]) {
        recipeSteps[index].settings[key] = value;
        if (autoBake) bakeRecipe();
    }
}

async function bakeRecipe() {
    const input = document.getElementById('inputText').value;
    if (!input && recipeSteps.length > 0) {
        setStatus('ready', 'Waiting for input…');
        return;
    }
    if (recipeSteps.length === 0) {
        document.getElementById('outputText').value = '';
        updateOutputSize();
        setStatus('ready', 'Ready');
        return;
    }

    const bakeBtn = document.getElementById('bakeBtn');
    bakeBtn.classList.add('processing');
    setStatus('processing', 'Processing…');

    const startTime = performance.now();
    let data = input;

    try {
        for (let i = 0; i < recipeSteps.length; i++) {
            const step = recipeSteps[i];
            const fn = opFunctions[step.opId];
            if (!fn) continue;

            const result = await fn(data, step.settings);
            if (result.success) {
                data = result.output;
            } else {
                const op = operations.find(o => o.id === step.opId);
                document.getElementById('outputText').value = `Error at step ${i + 1} (${op?.name || step.opId}): ${result.error}`;
                document.getElementById('outputText').classList.add('error-text');
                document.getElementById('outputText').classList.remove('output-text');
                updateOutputSize();
                setStatus('error', `Error at step ${i + 1}`);
                bakeBtn.classList.remove('processing');
                return;
            }
        }

        const elapsed = (performance.now() - startTime).toFixed(1);
        document.getElementById('outputText').value = data;
        document.getElementById('outputText').classList.remove('error-text');
        document.getElementById('outputText').classList.add('output-text');
        updateOutputSize();
        setStatus('ready', `Baked in ${elapsed}ms`);
        document.getElementById('timeInfo').textContent = `${recipeSteps.length} step${recipeSteps.length > 1 ? 's' : ''} · ${elapsed}ms`;
    } catch (e) {
        document.getElementById('outputText').value = `Pipeline error: ${String(e)}`;
        document.getElementById('outputText').classList.add('error-text');
        setStatus('error', 'Pipeline error');
    }

    bakeBtn.classList.remove('processing');
}

function handleOpClick(opId) {
    if (currentMode === 'recipe') {
        addRecipeStep(opId);
    } else {
        
        singleOpProcess(opId);
    }
}

async function singleOpProcess(opId) {
    const op = operations.find(o => o.id === opId);
    if (!op) return;

    const input = document.getElementById('inputText').value;
    if (!input) {
        showToast('Please enter some input text first.');
        return;
    }

    
    const settings = {};
    
    op.settings.forEach(s => {
        settings[s.key] = s.default !== undefined ? s.default : '';
    });

    
    if (op.settings.some(s => s.type === 'text' && !settings[s.key])) {
        
        addRecipeStep(opId);
        showToast('Fill in the required settings, then click BAKE.');
        return;
    }

    setStatus('processing', 'Processing…');
    const fn = opFunctions[opId];
    if (!fn) return;

    const startTime = performance.now();
    const result = await fn(input, settings);
    const elapsed = (performance.now() - startTime).toFixed(1);

    if (result.success) {
        document.getElementById('outputText').value = result.output;
        document.getElementById('outputText').classList.remove('error-text');
        document.getElementById('outputText').classList.add('output-text');
        setStatus('ready', `${op.name} · ${elapsed}ms`);
    } else {
        document.getElementById('outputText').value = `Error: ${result.error}`;
        document.getElementById('outputText').classList.add('error-text');
        setStatus('error', result.error);
    }
    updateOutputSize();
}

function setMode(mode) {
    currentMode = mode;
    document.getElementById('modeRecipe').classList.toggle('active', mode === 'recipe');
    document.getElementById('modeSingle').classList.toggle('active', mode === 'single');
}

function toggleAutoBake() {
    autoBake = !autoBake;
    const indicator = document.getElementById('autoBakeIndicator');
    indicator.classList.toggle('on', autoBake);
    indicator.classList.toggle('off', !autoBake);
    indicator.innerHTML = `<span class="auto-bake-dot"></span> Auto Bake ${autoBake ? 'ON' : 'OFF'}`;
    if (autoBake) bakeRecipe();
}

function setStatus(type, text) {
    const dot = document.getElementById('statusDot');
    const txt = document.getElementById('statusText');
    dot.className = 'status-dot';
    if (type === 'error') dot.classList.add('error');
    if (type === 'processing') dot.classList.add('processing');
    txt.textContent = text;
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function updateInputSize() {
    const text = document.getElementById('inputText').value;
    document.getElementById('inputSize').textContent = formatBytes(new TextEncoder().encode(text).length);
}

function updateOutputSize() {
    const text = document.getElementById('outputText').value;
    document.getElementById('outputSize').textContent = formatBytes(new TextEncoder().encode(text).length);
}

function copyOutput() {
    const output = document.getElementById('outputText').value;
    if (!output) return;
    navigator.clipboard.writeText(output).then(() => {
        const btn = document.getElementById('copyBtn');
        btn.classList.add('copied');
        btn.innerHTML = '✅ Copied!';
        setTimeout(() => {
            btn.classList.remove('copied');
            btn.innerHTML = '📋 Copy';
        }, 2000);
    });
}

function clearInput() {
    document.getElementById('inputText').value = '';
    updateInputSize();
    if (autoBake) bakeRecipe();
}

async function pasteFromClipboard() {
    try {
        const text = await navigator.clipboard.readText();
        document.getElementById('inputText').value = text;
        updateInputSize();
        if (autoBake) bakeRecipe();
    } catch (e) {
        showToast('Clipboard access denied.');
    }
}

function useOutputAsInput() {
    const output = document.getElementById('outputText').value;
    if (!output) return;
    document.getElementById('inputText').value = output;
    updateInputSize();
    if (autoBake) bakeRecipe();
}

function showToast(msg) {
    const toast = document.getElementById('errorToast');
    document.getElementById('errorToastMsg').textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

document.getElementById('searchInput').addEventListener('input', renderOps);

document.getElementById('inputText').addEventListener('input', () => {
    updateInputSize();
    if (autoBake && recipeSteps.length > 0) bakeRecipe();
});

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        bakeRecipe();
    }
});

renderCategoryTabs();
renderOps();
updateInputSize();
updateOutputSize();

