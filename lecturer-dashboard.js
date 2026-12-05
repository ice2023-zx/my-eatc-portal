
// EASTC LECTURER DASHBOARD - SUPABASE

let courses = [];
let notes = [];

const courseSelect = document.getElementById("course");
const uploadForm = document.getElementById("uploadForm");
const uploadedNotes = document.getElementById("uploadedNotes");
const totalNotes = document.getElementById("totalNotes");
const uploadMessage = document.getElementById("uploadMessage");

let currentUser = null;

// CHECK LECTURER LOGIN
async function checkLecturer() {
    const { data: { user }, error } =
        await eastcSupabase.auth.getUser();

    if (error || !user) {
        alert("Please login first.");
        window.location.href = "login.html";
        return false;
    }

    const { data: profile, error: profileError } =
        await eastcSupabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();

    if (profileError || !profile || profile.role !== "lecturer") {
        alert("Access denied. Lecturers only.");
        window.location.href = "login.html";
        return false;
    }

    currentUser = user;
    return true;
}

// LOAD COURSES FROM SUPABASE
async function loadCourses() {
    courseSelect.innerHTML =
        '<option value="">Loading courses...</option>';

    const { data, error } = await eastcSupabase
        .from("courses")
        .select("id, name, code")
        .order("name");

    if (error) {
        console.error(error);
        courseSelect.innerHTML =
            '<option value="">Failed to load courses</option>';
        alert("Could not load courses: " + error.message);
        return;
    }

    courses = data || [];

    const courseCount = document.getElementById("courseCount");
    if (courseCount) courseCount.textContent = courses.length;

    courseSelect.innerHTML =
        '<option value="">Select Course</option>';

    courses.forEach(function(course) {
        const option = document.createElement("option");
        option.value = course.id;
        option.textContent =
            course.name + " (" + course.code + ")";
        courseSelect.appendChild(option);
    });
}

// LOAD NOTES FROM SUPABASE
async function loadNotes() {
    uploadedNotes.textContent = "Loading notes...";

    const { data, error } = await eastcSupabase
        .from("lecture_notes")
        .select("id, course_id, title, topic, semester, file_name, file_path, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        uploadedNotes.textContent =
            "Could not load notes: " + error.message;
        return;
    }

    // Show only this lecturer's own uploads (files live in a folder named after their id)
    notes = (data || []).filter(function (n) {
        return n.file_path.startsWith(currentUser.id + "/");
    });
    displayNotes();
}

// UPLOAD PDF
uploadForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const courseId = courseSelect.value;
    const title =
        document.getElementById("title").value.trim();
    const topic =
        document.getElementById("topic").value.trim();
    const semester =
        document.getElementById("semester").value;

    const fileInput = document.getElementById("noteFile");
    const file = fileInput.files[0];

    if (!courseId || !title || !topic || !semester || !file) {
        alert("Please fill in all fields and select a PDF.");
        return;
    }

    if (file.type !== "application/pdf") {
        alert("Only PDF files are allowed.");
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        alert("Please select a PDF smaller than 2MB.");
        return;
    }

    const uploadButton =
        uploadForm.querySelector('button[type="submit"]');

    if (uploadButton) {
        uploadButton.disabled = true;
        uploadButton.textContent = "Uploading...";
    }

    uploadMessage.textContent = "";

    try {
        // Create a safe file name
        const safeFileName = file.name.replace(
            /[^a-zA-Z0-9._-]/g,
            "_"
        );

        // Store file inside lecturer's own folder
        const filePath =
            currentUser.id + "/" +
            courseId + "/" +
            Date.now() + "_" + safeFileName;

        // Upload PDF to Supabase Storage
        const { error: storageError } =
            await eastcSupabase.storage
                .from("eastc-lecture-notes")
                .upload(filePath, file, {
                    contentType: "application/pdf",
                    upsert: false
                });

        if (storageError) throw storageError;

        // Save note information in database
        const { error: databaseError } =
            await eastcSupabase
                .from("lecture_notes")
                .insert([{
                    course_id: courseId,
                    title: title,
                    topic: topic,
                    semester: semester,
                    file_name: file.name,
                    file_path: filePath
                }]);

        if (databaseError) {
            // Remove uploaded file if database save fails
            await eastcSupabase.storage
                .from("eastc-lecture-notes")
                .remove([filePath]);

            throw databaseError;
        }

        uploadMessage.textContent =
            "Lecture notes uploaded successfully!";

        uploadForm.reset();
        await loadNotes();

    } catch (error) {
        console.error("UPLOAD ERROR:", error);
        alert("Upload failed: " + error.message);
    } finally {
        if (uploadButton) {
            uploadButton.disabled = false;
            uploadButton.textContent = "Upload Notes";
        }
    }
});

// DISPLAY NOTES
function displayNotes() {
    uploadedNotes.innerHTML = "";
    totalNotes.textContent = notes.length;

    if (notes.length === 0) {
        uploadedNotes.innerHTML =
            '<p class="empty-message">No notes uploaded yet.</p>';
        return;
    }

    notes.forEach(function(note) {
        const course = courses.find(function(item) {
            return item.id === note.course_id;
        });

        const item = document.createElement("div");
        item.className = "note-item";

        const heading = document.createElement("h3");
        heading.textContent = note.title;

        const courseText = document.createElement("p");
        courseText.textContent =
            "Course: " + (course ? course.name : "Unknown");

        const topicText = document.createElement("p");
        topicText.textContent = "Topic: " + note.topic;

        const semesterText = document.createElement("p");
        semesterText.textContent = "Semester: " + note.semester;

        const actions = document.createElement("div");
        actions.className = "note-actions";

        const viewLink = document.createElement("a");
        viewLink.href = "#";
        viewLink.textContent = "View PDF";
        viewLink.addEventListener("click", async function (event) {
            event.preventDefault();
            const { data, error } = await eastcSupabase.storage
                .from("eastc-lecture-notes")
                .createSignedUrl(note.file_path, 60);
            if (error) {
                alert("Could not open file: " + error.message);
                return;
            }
            window.open(data.signedUrl, "_blank", "noopener");
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-btn";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", function () {
            deleteNote(note);
        });

        actions.append(viewLink, deleteButton);
        item.append(heading, courseText, topicText, semesterText, actions);

        uploadedNotes.appendChild(item);
    });
}

// DELETE NOTE
async function deleteNote(note) {
    if (!confirm("Delete \"" + note.title + "\"?")) return;

    const { error: databaseError } = await eastcSupabase
        .from("lecture_notes").delete().eq("id", note.id);
    if (databaseError) {
        alert("Delete failed: " + databaseError.message);
        return;
    }
    await eastcSupabase.storage.from("eastc-lecture-notes").remove([note.file_path]);
    await loadNotes();
}

// LOGOUT
async function logout() {
    if (confirm("Are you sure you want to logout?")) {
        await eastcSupabase.auth.signOut();
        window.location.href = "login.html";
    }
}

// START DASHBOARD
async function startDashboard() {
    const allowed = await checkLecturer();

    if (allowed) {
        await loadCourses();
        await loadNotes();
    }
}

startDashboard();
