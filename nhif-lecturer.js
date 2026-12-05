// NHIF batches: upload and delete (lecturer dashboard)
(function () {
    const BUCKET = "eastc-nhif-batches";
    const form = document.getElementById("nhifForm");
    const list = document.getElementById("nhifUploads");

    const ALLOWED = {
        ".pdf": "application/pdf",
        ".doc": "application/msword",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".ppt": "application/vnd.ms-powerpoint",
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ".xls": "application/vnd.ms-excel",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    };

    function getExt(name) {
        const n = String(name || "");
        const i = n.lastIndexOf(".");
        return i >= 0 ? n.slice(i).toLowerCase() : "";
    }

    function isAllowed(file) {
        const ext = getExt(file.name);
        return !!ALLOWED[ext];
    }

    async function getUserId() {
        const { data } = await eastcSupabase.auth.getSession();
        return data.session ? data.session.user.id : null;
    }

    function showMessage(text) {
        const p = document.createElement("p");
        p.className = "empty-message";
        p.textContent = text;
        list.replaceChildren(p);
    }

    async function loadBatches() {
        const userId = await getUserId();
        if (!userId) return;

        const { data, error } = await eastcSupabase
            .from("nhif_batches")
            .select("id, title, description, file_path, file_name")
            .eq("uploaded_by", userId)
            .order("created_at", { ascending: false });

        if (error) return showMessage("Could not load batches: " + error.message);
        if (!data.length) return showMessage("No batches uploaded yet.");

        list.replaceChildren();
        data.forEach(function (batch) {
            const item = document.createElement("div");
            item.className = "note-item";

            const title = document.createElement("h3");
            title.textContent = batch.title;

            const description = document.createElement("p");
            description.textContent = batch.description || (batch.file_name ? "File: " + batch.file_name : "");

            const view = document.createElement("a");
            view.href = eastcSupabase.storage.from(BUCKET).getPublicUrl(batch.file_path).data.publicUrl;
            view.target = "_blank";
            view.rel = "noopener";
            view.textContent = "Open file";

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "delete-btn";
            remove.textContent = "Delete";
            remove.addEventListener("click", function () { deleteBatch(batch); });

            const actions = document.createElement("div");
            actions.className = "note-actions";
            actions.append(view, remove);

            item.append(title, description, actions);
            list.appendChild(item);
        });
    }

    async function deleteBatch(batch) {
        if (!confirm("Delete \"" + batch.title + "\"?")) return;

        // Collect file paths from nhif_batch_files (new model) plus the batch's own file.
        let paths = [batch.file_path].filter(Boolean);
        try {
            const { data } = await eastcSupabase
                .from("nhif_batch_files")
                .select("file_path")
                .eq("batch_id", batch.id);
            if (data && data.length) {
                data.forEach(function (r) { if (r.file_path) paths.push(r.file_path); });
            }
        } catch (e) { /* table may not exist yet */ }

        // Deduplicate
        paths = Array.from(new Set(paths));

        const { error: storageError } = await eastcSupabase.storage.from(BUCKET).remove(paths);
        if (storageError) return alert("Delete failed: " + storageError.message);

        const { error } = await eastcSupabase.from("nhif_batches").delete().eq("id", batch.id);
        if (error) return alert("Delete failed: " + error.message);

        await loadBatches();
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const title = document.getElementById("nhifTitle").value.trim();
        const description = document.getElementById("nhifDescription").value.trim();
        const file = document.getElementById("nhifFile").files[0];

        if (!title || !file) return alert("Enter the batch name and select a file.");
        if (!isAllowed(file)) return alert("Allowed file types: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX.");
        if (file.size > 10 * 1024 * 1024) return alert("Please select a file smaller than 10MB.");

        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = "Uploading...";

        try {
            const userId = await getUserId();
            if (!userId) throw new Error("Please login again.");

            const ext = getExt(file.name);
            const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
            const filePath = userId + "/" + Date.now() + "_" + safeName;
            const contentType = ALLOWED[ext] || file.type || "application/octet-stream";

            const { error: storageError } = await eastcSupabase.storage
                .from(BUCKET)
                .upload(filePath, file, { contentType: contentType, upsert: false });
            if (storageError) throw storageError;

            const { data: batchData, error } = await eastcSupabase.from("nhif_batches").insert({
                title: title,
                description: description,
                file_name: file.name,
                file_path: filePath
            }).select("id").single();

            if (error) {
                await eastcSupabase.storage.from(BUCKET).remove([filePath]);
                throw error;
            }

            // Also insert into nhif_batch_files for the new multi-file model (best effort).
            try {
                const batchId = batchData ? batchData.id : null;
                if (batchId) {
                    await eastcSupabase.from("nhif_batch_files").insert({
                        batch_id: batchId,
                        file_name: file.name,
                        file_path: filePath,
                        file_type: ext.replace(".", "").toUpperCase() || null,
                        uploaded_by: userId
                    });
                }
            } catch (e) {
                console.warn("Could not insert into nhif_batch_files (table may not exist yet):", e.message || e);
            }

            form.reset();
            await loadBatches();
            alert("NHIF batch uploaded successfully!");
        } catch (error) {
            alert("Upload failed: " + error.message);
        } finally {
            button.disabled = false;
            button.textContent = "Upload Batch";
        }
    });

    loadBatches();
})();
