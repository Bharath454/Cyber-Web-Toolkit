function showToast(msg, isError = false) {
    let toast = document.getElementById("toast");
    toast.innerText = msg;
    toast.style.backgroundColor = isError ? "#d32f2f" : "#2e7d32";
    toast.style.visibility = "visible";
    toast.style.opacity = "1";
    toast.style.bottom = "40px";
    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.bottom = "30px";
        setTimeout(() => toast.style.visibility = "hidden", 300);
    }, 3000);
}

function upload() {
    let f = document.getElementById("file").files[0];
    if (!f) return showToast("⚠️ Please select a file first", true);

    let data = new FormData();
    data.append("file", f);

    showToast("Uploading...", false);

    fetch("/integrity/upload", {
        method: "POST",
        body: data
    })
    .then(res => res.json())
    .then(res => {
        if (res.error) throw new Error(res.error);
        showToast("✅ Upload successful", false);
        setTimeout(() => location.reload(), 1000);
    })
    .catch(err => showToast("❌ Error: " + err.message, true));
}

function uploadUpdate(baselineName, inputElement) {
    let f = inputElement.files[0];
    if (!f) return;

    let data = new FormData();
    data.append("file", f);
    data.append("baseline_filename", baselineName);

    showToast("Verifying...", false);

    fetch("/integrity/upload", {
        method: "POST",
        body: data
    })
    .then(res => res.json())
    .then(res => {
        if (res.error) throw new Error(res.error);
        showToast("✅ Verification complete", false);
        setTimeout(() => location.reload(), 1000);
    })
    .catch(err => showToast("❌ Error: " + err.message, true));
}

function openHistory(name) {
    document.getElementById("modal").style.display = "flex";
    document.getElementById("modal-title").innerText = name;

    fetch("/integrity/history/" + encodeURIComponent(name))
        .then(r => r.json())
        .then(rows => {
            let html = "";
            rows.forEach(r => {
                html += `
        <div class="history ${r.status.toLowerCase()}">
            <b>${r.status}</b><br>
            Size: ${r.size} Bytes<br>
            Hash: ${r.hash}<br>
            <small>${r.time}</small>
        </div>`;
            });
            document.getElementById("history").innerHTML = html;
        });
}

function closeModal() {
    document.getElementById("modal").style.display = "none";
}

function removeFile(e, filename) {
    e.stopPropagation();
    if (!confirm("Delete file & history?")) return;

    fetch("/integrity/clear_history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename })
    }).then(() => location.reload());
}
