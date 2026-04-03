        let map = L.map('map').setView([20, 0], 2);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19
        }).addTo(map);

        let marker;
        let lastMetadata = null;
        let lastFileInfo = null;
        let lastFileName = null;
        let lastCategory = null;

        // Category icon/color mapping
        const categoryConfig = {
            image:     { icon: "🖼️", label: "Image",        color: "#8b5cf6" },
            pdf:       { icon: "📄", label: "PDF Document",  color: "#ef4444" },
            docx:      { icon: "📝", label: "Word Document", color: "#2563eb" },
            pptx:      { icon: "📊", label: "Presentation",  color: "#f97316" },
            spreadsheet:{ icon: "📈", label: "Spreadsheet",  color: "#16a34a" },
            csv:       { icon: "📈", label: "CSV Data",      color: "#059669" },
            json:      { icon: "📋", label: "JSON File",     color: "#eab308" },
            audio:     { icon: "🎵", label: "Audio",         color: "#ec4899" },
            video:     { icon: "🎬", label: "Video",         color: "#a855f7" },
            archive:   { icon: "📦", label: "Archive",       color: "#78716c" },
            archive_other: { icon: "📦", label: "Archive",   color: "#78716c" },
            text:      { icon: "💻", label: "Text / Code",   color: "#06b6d4" },
            generic:   { icon: "📎", label: "File",          color: "#64748b" },
        };

        // Preview for images only
        document.getElementById("fileInput").addEventListener("change", () => {
            const file = document.getElementById("fileInput").files[0];
            const preview = document.getElementById("previewImg");

            if (file && file.type.startsWith("image/")) {
                preview.src = URL.createObjectURL(file);
                preview.style.display = "block";
            } else {
                preview.style.display = "none";
            }

            // Hide banner when file is selected
            const banner = document.getElementById("supportedBanner");
            if (banner && file) {
                banner.style.display = "none";
            }
        });

        function uploadFile() {
            const fileInput = document.getElementById('fileInput');
            const file = fileInput.files[0];
            if (!file) return alert("Select a file!");

            document.getElementById("loader").style.display = "block";
            document.getElementById("metadata").innerHTML = "";
            document.getElementById("downloadPdfBtn").style.display = "none";

            const formData = new FormData();
            formData.append("file", file);

            fetch("/metadata/upload", { method: "POST", body: formData })
                .then(res => {
                    if (!res.ok) {
                        return res.text().then(text => {
                            try { return JSON.parse(text); } catch(e) { throw new Error("Server error: " + res.status); }
                        });
                    }
                    return res.json();
                })
                .then(data => {
                    document.getElementById("loader").style.display = "none";

                    if (data.error) {
                        alert("Error: " + data.error);
                        return;
                    }

                    lastMetadata = data.Metadata;
                    lastFileInfo = data.FileInfo || {};
                    lastFileName = data.File;
                    lastCategory = data.Category || "generic";

                    if (data.Metadata && data.Metadata.Error) {
                        const container = document.getElementById("metadata");
                        container.innerHTML = `<div class="card" style="color:red; font-weight:bold; padding:15px;">
                            ❌ Error: ${data.Metadata.Error}
                        </div>`;
                        return;
                    }

                    displayMetadata(data);
                    showMap(data);
                    document.getElementById("downloadPdfBtn").style.display = "block";
                })
                .catch(err => {
                    document.getElementById("loader").style.display = "none";
                    alert("Error uploading file: " + err.message);
                });
        }

        function displayMetadata(data) {
            const container = document.getElementById("metadata");
            const meta = data.Metadata || {};
            const fileInfo = data.FileInfo || {};
            const category = data.Category || "generic";
            const config = categoryConfig[category] || categoryConfig.generic;

            const skipKeys = ["MakerNote", "UserComment", "PrintImageMatching", "ComponentsConfiguration"];

            // ---------- FILE INFO SECTION ----------
            let fileInfoRows = "";
            for (const [key, value] of Object.entries(fileInfo)) {
                const displayValue = typeof value === "object" ? JSON.stringify(value) : value;
                fileInfoRows += `<tr><td><strong>${key}</strong></td><td>${displayValue}</td></tr>`;
            }

            // ---------- TYPE-SPECIFIC METADATA SECTION ----------
            let metaRows = "";
            let gpsFound = false;
            let hasMetaEntries = false;

            for (const [key, value] of Object.entries(meta)) {
                // Check GPS first before skip filter
                if (key === "GPS" && typeof value === "object") {
                    gpsFound = true;
                    continue;
                }
                if (skipKeys.includes(key)) continue;
                const displayValue = typeof value === "object" ? JSON.stringify(value) : value;
                metaRows += `<tr><td><strong>${key}</strong></td><td>${displayValue}</td></tr>`;
                hasMetaEntries = true;
            }

            // ---------- BUILD HTML ----------

            // Category badge
            const catBadge = `<span class="category-badge" style="background:${config.color}15; color:${config.color}; border:1px solid ${config.color}40;">
                ${config.icon} ${config.label}
            </span>`;

            // GPS badge (only for images)
            let gpsBadge = "";
            if (category === "image") {
                gpsBadge = gpsFound
                    ? `<span class="gps-badge gps-found">📍 GPS Location Found</span>`
                    : `<span class="gps-badge gps-not-found">📍 No GPS Location</span>`;
            }

            // Hash
            let hashRow = "";
            if (data.Hash) {
                hashRow = `<div class="hash-display">
                    <span class="hash-label">🔒 SHA-256:</span>
                    <code class="hash-value">${data.Hash}</code>
                </div>`;
            }

            let html = `<div class="card">
                <h2>${data.File}</h2>
                <div class="badge-row">
                    ${catBadge}
                    ${gpsBadge}
                </div>
                ${hashRow}`;

            // File System Info section
            if (fileInfoRows) {
                html += `<div class="section-title">📁 File System Info</div>
                    <table>${fileInfoRows}</table>`;
            }

            // Type-specific metadata section
            if (hasMetaEntries) {
                const sectionLabels = {
                    image: "🖼️ Image & EXIF Metadata",
                    pdf: "📄 PDF Document Properties",
                    docx: "📝 Word Document Properties",
                    pptx: "📊 Presentation Properties",
                    spreadsheet: "📈 Spreadsheet Properties",
                    csv: "📈 CSV Data Properties",
                    json: "📋 JSON Structure",
                    audio: "🎵 Audio Metadata",
                    video: "🎬 Video Metadata",
                    archive: "📦 Archive Contents",
                    archive_other: "📦 Archive Info",
                    text: "💻 Text / Code Analysis",
                    generic: "📎 File Properties",
                };
                const sectionLabel = sectionLabels[category] || "📎 Metadata";
                html += `<div class="section-title">${sectionLabel}</div>
                    <table>${metaRows}</table>`;
            } else if (!meta.Info && !meta.Error) {
                html += `<div class="no-exif-note">
                    ℹ️ No specialized metadata found for this file type. The file system information above shows all available details.
                </div>`;
            }

            // Info message (for unsupported archive types etc.)
            if (meta.Info) {
                html += `<div class="info-note">
                    ℹ️ ${meta.Info}
                </div>`;
            }

            html += `</div>`;
            container.innerHTML = html;
        }

        function showMap(data) {
            const mapDiv = document.getElementById("map");
            const meta = data.Metadata || {};

            if (meta.GPS) {
                const { Latitude, Longitude } = meta.GPS;
                mapDiv.style.display = "block";
                map.setView([Latitude, Longitude], 16);

                if (marker) map.removeLayer(marker);

                marker = L.marker([Latitude, Longitude]).addTo(map)
                    .bindPopup(`📍 Location: ${Latitude.toFixed(6)}, ${Longitude.toFixed(6)}`)
                    .openPopup();

                setTimeout(() => map.invalidateSize(), 100);
            } else {
                mapDiv.style.display = "none";
                if (marker) map.removeLayer(marker);
                map.setView([20, 0], 2);
            }
        }

        function clearAll() {
            document.getElementById("fileInput").value = "";
            document.getElementById("metadata").innerHTML = "";
            document.getElementById("previewImg").style.display = "none";
            document.getElementById("downloadPdfBtn").style.display = "none";
            document.getElementById("map").style.display = "none";

            // Show banner again
            const banner = document.getElementById("supportedBanner");
            if (banner) banner.style.display = "block";

            if (marker) map.removeLayer(marker);
            map.setView([20, 0], 2);
        }

        document.getElementById("downloadPdfBtn").addEventListener("click", () => {
            if (!lastMetadata) return alert("Upload a file first!");

            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();

            doc.setFont("Helvetica", "bold");
            doc.setFontSize(18);
            doc.text("Metadata Report", 14, 20);

            doc.setFont("Helvetica", "normal");
            doc.setFontSize(12);

            let y = 35;
            doc.text("File: " + lastFileName, 14, y);
            y += 8;

            const config = categoryConfig[lastCategory] || categoryConfig.generic;
            doc.text("Type: " + config.label, 14, y);
            y += 12;

            // File System Info
            if (lastFileInfo && Object.keys(lastFileInfo).length > 0) {
                doc.setFont("Helvetica", "bold");
                doc.setFontSize(13);
                doc.text("File System Info", 14, y);
                y += 8;
                doc.setFont("Helvetica", "normal");
                doc.setFontSize(11);

                for (let key in lastFileInfo) {
                    let value = typeof lastFileInfo[key] === "object"
                        ? JSON.stringify(lastFileInfo[key], null, 2)
                        : String(lastFileInfo[key]);
                    if (value.length > 80) value = value.substring(0, 77) + "...";
                    doc.text(`${key}: ${value}`, 14, y);
                    y += 7;
                    if (y > 280) { doc.addPage(); y = 20; }
                }
                y += 5;
            }

            // Metadata
            doc.setFont("Helvetica", "bold");
            doc.setFontSize(13);
            doc.text("Metadata Details", 14, y);
            y += 8;
            doc.setFont("Helvetica", "normal");
            doc.setFontSize(11);

            for (let key in lastMetadata) {
                let value = typeof lastMetadata[key] === "object"
                    ? JSON.stringify(lastMetadata[key], null, 2)
                    : String(lastMetadata[key]);
                if (value.length > 80) value = value.substring(0, 77) + "...";
                doc.text(`${key}: ${value}`, 14, y);
                y += 7;
                if (y > 280) { doc.addPage(); y = 20; }
            }

            doc.save("metadata_report.pdf");
        });