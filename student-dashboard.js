// EASTC STUDENT DASHBOARD - SUPABASE

const courseContainer = document.getElementById("courseContainer");
const notesContainer = document.getElementById("notesContainer");
const searchInput = document.getElementById("searchNotes");

let courses = [];
let notes = [];

// LOAD COURSES
async function loadCourses() {
    courseContainer.textContent = "Loading courses...";

    const { data, error } = await eastcSupabase
        .from("courses")
        .select("id, name, code")
        .order("name");

    if (error) {
        courseContainer.textContent = "Failed to load courses.";
        console.error(error);
        return;
    }

    courses = data || [];
    displayCourses();
}

// DISPLAY COURSES
function displayCourses() {
    courseContainer.innerHTML = "";

    courses.forEach(function(course) {
        const card = document.createElement("div");
        card.className = "course-card";

        const heading = document.createElement("h3");
        heading.textContent = course.name;

        const code = document.createElement("p");
        const total = notes.filter(function (n) { return n.course_id === course.id; }).length;
        code.textContent = course.code;

        const meta = document.createElement("p");
        meta.className = "course-meta";
        meta.textContent = total + (total === 1 ? " note" : " notes");

        const button = document.createElement("button");
        button.textContent = "View Notes";

        button.addEventListener("click", function() {
            showCourseNotes(course.id);
        });

        card.append(heading, code, meta, button);
        courseContainer.appendChild(card);
    });

    const courseCount = document.getElementById("courseCount");
    if (courseCount) courseCount.textContent = courses.length;
}

// LOAD NOTES
async function loadNotes() {
    notesContainer.textContent = "Loading lecture notes...";

    const { data, error } = await eastcSupabase
        .from("lecture_notes")
        .select("id, course_id, title, topic, semester, file_name, file_path, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        notesContainer.textContent = "Failed to load notes.";
        return;
    }

    notes = data || [];

    const noteCount = document.getElementById("noteCount");
    if (noteCount) noteCount.textContent = notes.length;

    displayNotes(notes);
}

// DISPLAY NOTES
function displayNotes(list) {
    notesContainer.innerHTML = "";

    if (list.length === 0) {
        notesContainer.innerHTML = '<p class="empty-message">No lecture notes found.</p>';
        return;
    }

    list.forEach(function(note) {
        const card = document.createElement("div");
        card.className = "note-card";

        const heading = document.createElement("h3");
        heading.textContent = note.title;

        const course = courses.find(function(item) {
            return item.id === note.course_id;
        });

        const courseText = document.createElement("p");
        courseText.textContent =
            "Course: " + (course ? course.name : "Unknown");

        const topic = document.createElement("p");
        topic.textContent = "Topic: " + note.topic;

        const semester = document.createElement("p");
        semester.textContent = "Semester: " + note.semester;

        const link = document.createElement("a");
        link.href = "#";
        link.textContent = "Download PDF";

        link.addEventListener("click", async function (event) {
            event.preventDefault();

            const { data, error } = await eastcSupabase.storage
                .from("eastc-lecture-notes")
                .download(note.file_path);

            if (error) {
                alert("Download failed: " + error.message);
                return;
            }

            const url = URL.createObjectURL(data);
            const a = document.createElement("a");
            a.href = url;
            a.download = note.file_name;
            a.click();
            URL.revokeObjectURL(url);
        });

        const date = document.createElement("p");
        date.textContent = "Uploaded: " + new Date(note.created_at).toLocaleDateString();

        const view = document.createElement("a");
        view.href = "#";
        view.textContent = "View PDF";
        view.addEventListener("click", async function (event) {
            event.preventDefault();
            // Open the tab first so the browser does not block it
            const tab = window.open("", "_blank");
            const { data, error } = await eastcSupabase.storage
                .from("eastc-lecture-notes")
                .createSignedUrl(note.file_path, 60);
            if (error) {
                if (tab) tab.close();
                alert("Could not open file: " + error.message);
                return;
            }
            if (tab) tab.location.href = data.signedUrl;
            else window.location.href = data.signedUrl;
        });

        const actions = document.createElement("div");
        actions.className = "note-actions";
        actions.append(view, link);

        card.append(heading, courseText, topic, semester, date, actions);
        notesContainer.appendChild(card);
    });
}

// FILTER NOTES
if (searchInput) {
    searchInput.addEventListener("input", function() {
        const value = searchInput.value.toLowerCase();

        const filtered = notes.filter(function(note) {
            return (
                note.title.toLowerCase().includes(value) ||
                note.topic.toLowerCase().includes(value)
            );
        });

        displayNotes(filtered);
    });
}

// SHOW NOTES FOR SELECTED COURSE
function showCourseNotes(courseId) {
    const filtered = notes.filter(function(note) {
        return note.course_id === courseId;
    });

    if (searchInput) searchInput.value = "";
    displayNotes(filtered);

    document.getElementById("notes").scrollIntoView({
        behavior: "smooth"
    });
}

// COURSE FILTER RESET
const showAll = document.getElementById("showAllNotes");
if (showAll) {
    showAll.addEventListener("click", function () {
        if (searchInput) searchInput.value = "";
        displayNotes(notes);
    });
}

// INITIALIZE
async function startStudentDashboard() {
    await loadCourses();
    await loadNotes();
    displayCourses();
}

startStudentDashboard();