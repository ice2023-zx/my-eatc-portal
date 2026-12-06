const courseContainer = document.getElementById("courseContainer");

async function loadHomeCourses() {
    courseContainer.innerHTML = '<p style="color:#687873">Loading courses...</p>';

    let courses = [];
    try {
        const { data, error } = await eastcSupabase
            .from("courses")
            .select("name, code")
            .order("name");

        if (error) throw error;
        courses = data || [];
    } catch (err) {
        console.error(err);
        courseContainer.innerHTML = '<p style="color:#687873">Could not load courses from database. Please check your connection.</p>';
        return;
    }

    if (courses.length === 0) {
        courseContainer.innerHTML = '<p style="color:#687873">No courses found in the database yet.</p>';
        return;
    }

    courseContainer.innerHTML = "";

    courses.forEach(function (course) {
        const card = document.createElement("div");
        card.className = "course-card";

        const heading = document.createElement("h3");
        heading.textContent = course.name;

        const code = document.createElement("p");
        code.textContent = course.code;

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "View notes";
        button.addEventListener("click", function () {
            window.location.href = "student-dashboard.html";
        });

        card.append(heading, code, button);
        courseContainer.appendChild(card);
    });
}

loadHomeCourses();

// ---------- NHIF batches (public, folder cards) ----------
function nhifFileType(fileName, fileType) {
    const name = String(fileName || "");
    const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
    const map = {
        pdf: "PDF", doc: "DOC", docx: "DOCX", ppt: "PPT", pptx: "PPTX", xls: "XLS", xlsx: "XLSX"
    };
    if (map[ext]) return map[ext];
    const declared = String(fileType || "").trim().toUpperCase();
    if (["PDF","DOC","DOCX","PPT","PPTX","XLS","XLSX"].includes(declared)) return declared;
    if (declared.includes("/")) {
        const t = declared.toLowerCase();
        if (t.includes("pdf")) return "PDF";
        if (t.includes("word")) return "DOC";
        if (t.includes("presentation") || t.includes("powerpoint")) return "PPT";
        if (t.includes("sheet") || t.includes("excel")) return "XLS";
    }
    return ext ? ext.toUpperCase() : "FILE";
}

function nhifPublicUrl(filePath) {
    return eastcSupabase.storage.from("eastc-nhif-batches").getPublicUrl(filePath).data.publicUrl;
}

async function openNhifFile(filePath) {
    const url = nhifPublicUrl(filePath);
    window.open(url, "_blank", "noopener");
}

async function downloadNhifFile(filePath, fileName) {
    try {
        const { data, error } = await eastcSupabase.storage
            .from("eastc-nhif-batches")
            .download(filePath);
        if (error) throw error;
        const url = URL.createObjectURL(data);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName || filePath.split("/").pop() || "download";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    } catch (err) {
        console.error(err);
        alert("Download failed: " + (err.message || "Please try again."));
    }
}

function createNhifFileRow(file) {
    const row = document.createElement("div");
    row.className = "nhif-file-row";

    const meta = document.createElement("div");
    meta.className = "nhif-file-meta";

    const name = document.createElement("p");
    name.className = "nhif-file-name";
    name.textContent = file.file_name || file.file_path.split("/").pop() || "Unnamed file";

    const details = document.createElement("p");
    details.className = "nhif-file-details";
    const type = nhifFileType(file.file_name, file.file_type);
    const date = file.created_at ? new Date(file.created_at).toLocaleDateString() : "-";
    details.textContent = "Type: " + type + " | Uploaded: " + date;

    meta.append(name, details);

    const actions = document.createElement("div");
    actions.className = "nhif-file-actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "nhif-action-btn";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", function () { openNhifFile(file.file_path); });

    const downloadBtn = document.createElement("button");
    downloadBtn.type = "button";
    downloadBtn.className = "nhif-action-btn secondary";
    downloadBtn.textContent = "Download";
    downloadBtn.addEventListener("click", function () { downloadNhifFile(file.file_path, file.file_name); });

    actions.append(openBtn, downloadBtn);
    row.append(meta, actions);
    return row;
}

async function loadNhifBatchFiles(batch) {
    // Prefer nhif_batch_files table (supports multiple files). Fallback to batch's own file.
    try {
        const { data, error } = await eastcSupabase
            .from("nhif_batch_files")
            .select("id, file_name, file_path, file_type, created_at")
            .eq("batch_id", batch.id)
            .order("created_at", { ascending: false });

        if (!error && data && data.length > 0) return data;
    } catch (err) {
        console.warn("nhif_batch_files not available, using fallback:", err.message || err);
    }

    // Fallback: existing single-file batch record
    if (batch.file_path) {
        return [{
            file_name: batch.file_name || (batch.title + " file"),
            file_path: batch.file_path,
            file_type: null,
            created_at: batch.created_at
        }];
    }
    return [];
}

async function loadNhifBatches() {
    const list = document.getElementById("nhifList");

    function showMessage(text) {
        const p = document.createElement("p");
        p.textContent = text;
        list.replaceChildren(p);
    }

    try {
        const { data, error } = await eastcSupabase
            .from("nhif_batches")
            .select("id, title, description, file_name, file_path, created_at")
            .order("created_at", { ascending: false });

        if (error) throw error;
        if (!data || data.length === 0) {
            const count = document.getElementById("nhifCount");
            if (count) count.textContent = "0 batch folders";
            showMessage("No NHIF batches yet.");
            return;
        }

        const count = document.getElementById("nhifCount");
        if (count) count.textContent = data.length + " batch folders";
        list.replaceChildren();
        data.forEach(function (batch) {
            const item = document.createElement("div");
            item.className = "nhif-item nhif-folder-card";

            const header = document.createElement("button");
            header.type = "button";
            header.className = "nhif-folder-header";
            header.setAttribute("aria-expanded", "false");

            const icon = document.createElement("span");
            icon.className = "nhif-folder-icon";
            icon.setAttribute("aria-hidden", "true");

            const info = document.createElement("div");
            info.className = "nhif-folder-info";
            const title = document.createElement("h3");
            title.textContent = batch.title;
            info.appendChild(title);

            const meta = document.createElement("p");
            meta.className = "nhif-folder-meta";
            const date = batch.created_at ? new Date(batch.created_at).toLocaleDateString() : "-";
            meta.textContent = "Batch folder | Created: " + date;
            info.appendChild(meta);

            if (batch.description) {
                const description = document.createElement("p");
                description.textContent = batch.description;
                description.className = "nhif-folder-desc";
                info.appendChild(description);
            }

            const chevron = document.createElement("span");
            chevron.className = "nhif-chevron";
            chevron.textContent = "Open folder →";

            header.append(icon, info, chevron);

            const filesPanel = document.createElement("div");
            filesPanel.className = "nhif-files-panel";
            filesPanel.style.display = "none";

            header.addEventListener("click", async function () {
                const isOpen = filesPanel.style.display === "block";
                // close others
                list.querySelectorAll(".nhif-files-panel").forEach(function (p) { p.style.display = "none"; });
                list.querySelectorAll(".nhif-folder-header").forEach(function (h) { h.setAttribute("aria-expanded", "false"); h.classList.remove("open"); });
                list.querySelectorAll(".nhif-chevron").forEach(function (c) { c.textContent = "Open folder →"; });

                if (isOpen) return;

                header.setAttribute("aria-expanded", "true");
                header.classList.add("open");
                chevron.textContent = "Close";
                filesPanel.style.display = "block";
                filesPanel.innerHTML = '<p class="nhif-loading">Loading files...</p>';

                const files = await loadNhifBatchFiles(batch);
                filesPanel.innerHTML = "";

                if (!files || files.length === 0) {
                    const empty = document.createElement("p");
                    empty.className = "nhif-loading";
                    empty.textContent = "No files found in this batch.";
                    filesPanel.appendChild(empty);
                    return;
                }

                const heading = document.createElement("p");
                heading.className = "nhif-files-heading";
                heading.textContent = "Files (" + files.length + ")";
                filesPanel.appendChild(heading);

                files.forEach(function (file) {
                    filesPanel.appendChild(createNhifFileRow(file));
                });
            });

            item.append(header, filesPanel);
            list.appendChild(item);
        });
    } catch (err) {
        console.error(err);
        showMessage("Could not load NHIF batches.");
    }
}

loadNhifBatches();


