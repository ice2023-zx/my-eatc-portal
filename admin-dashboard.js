// EASTC ADMIN DASHBOARD
let courses = [];
let notes = [];
let lecturers = [];
let studentTotal = null;

async function checkAdmin() {
    const { data: sessionData, error: sessionError } = await eastcSupabase.auth.getSession();

    if (sessionError || !sessionData.session) {
        window.location.href = "login.html";
        return false;
    }

    const { data: profile, error } = await eastcSupabase
        .from("profiles")
        .select("role")
        .eq("id", sessionData.session.user.id)
        .single();

    if (error || profile?.role !== "admin") {
        alert("Admin access required.");
        await eastcSupabase.auth.signOut();
        window.location.href = "login.html";
        return false;
    }
    return true;
}

// ---------- Courses ----------
async function loadCourses() {
    await loadNotes();
    const { data, error } = await eastcSupabase
        .from("courses").select("*").order("created_at", { ascending: false });

    if (error) {
        alert("Failed to load courses: " + error.message);
        return;
    }
    courses = data || [];
    displayCourses();
    updateStats();
}

function makeListItem(title, subtitle, onDelete) {
    const div = document.createElement("div");
    div.className = "list-item";

    const info = document.createElement("div");
    const name = document.createElement("span");
    name.textContent = title;
    info.appendChild(name);

    if (subtitle) {
        const sub = document.createElement("p");
        sub.textContent = subtitle;
        info.appendChild(sub);
    }
    div.appendChild(info);

    if (onDelete) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "delete-btn";
        button.textContent = "Delete";
        button.addEventListener("click", onDelete);
        div.appendChild(button);
    }
    return div;
}

function displayCourses() {
    const list = document.getElementById("courseList");
    list.innerHTML = "";

    if (courses.length === 0) {
        list.innerHTML = '<p class="empty-message">No courses yet. Add one above.</p>';
        return;
    }
    courses.forEach(function (course) {
        list.appendChild(makeListItem(course.name, "Code: " + course.code + ", " + countNotes(course.id) + " notes", function () {
            deleteCourse(course.id);
        }));
    });
}

document.getElementById("courseForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    const name = document.getElementById("courseName").value.trim();
    const code = document.getElementById("courseCode").value.trim();

    if (!name || !code) {
        alert("Enter course name and code.");
        return;
    }
    const { error } = await eastcSupabase.from("courses").insert({ name, code });
    if (error) {
        alert("Failed to add course: " + error.message);
        return;
    }
    event.target.reset();
    await loadCourses();
});

async function deleteCourse(id) {
    const n = countNotes(id);
    if (!confirm(n > 0 ? "This course has " + n + " lecture notes. Delete anyway?" : "Delete this course?")) return;
    const { error } = await eastcSupabase.from("courses").delete().eq("id", id);
    if (error) {
        alert("Failed to delete course: " + error.message);
        return;
    }
    await loadCourses();
}

// ---------- Lecturers ----------
async function loadUsers() {
    const { data, error } = await eastcSupabase.from("profiles").select("*");

    if (error) {
        console.warn("Could not load profiles:", error.message);
        document.getElementById("userList").innerHTML =
            '<p class="empty-message">Could not load lecturers. Check the profiles read policy for admins.</p>';
        return;
    }

    lecturers = (data || []).filter(function (p) { return p.role === "lecturer"; });
    studentTotal = (data || []).filter(function (p) { return p.role === "student"; }).length;
    displayUsers();
    updateStats();
}

function displayUsers() {
    const list = document.getElementById("userList");
    list.innerHTML = "";

    if (lecturers.length === 0) {
        list.innerHTML = '<p class="empty-message">No lecturers yet. Create one above.</p>';
        return;
    }
    lecturers.forEach(function (p) {
        list.appendChild(makeListItem(
            p.full_name || p.name || p.email || p.id,
            p.email && (p.full_name || p.name) ? p.email : "",
            function () { deleteLecturer(p.id, p.full_name || p.name || p.email || "this lecturer"); }
        ));
    });
}

document.getElementById("userForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    const form = event.target;
    const name = document.getElementById("userName").value.trim();
    const email = document.getElementById("userEmail").value.trim();
    const password = document.getElementById("userPassword").value;

    if (!name || !email || !password) {
        alert("Please fill all fields.");
        return;
    }
    if (password.length < 10) {
        alert("Password must have at least 10 characters.");
        return;
    }

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Creating...";

    try {
        const { data: sessionData, error: sessionError } = await eastcSupabase.auth.getSession();
        if (sessionError) throw sessionError;

        const token = sessionData.session?.access_token;
        if (!token) throw new Error("Please login as Admin again.");

        const { data, error } = await eastcSupabase.functions.invoke("create-lecturer", {
            body: { name, email, password },
            headers: { Authorization: "Bearer " + token }
        });
        if (error) {
            // Read the real reason returned by the Edge Function
            let reason = error.message;
            try {
                const body = await error.context.json();
                reason = body.error || body.message || JSON.stringify(body);
                reason += " (status " + error.context.status + ")";
            } catch (e) {}
            throw new Error(reason);
        }
        if (!data?.success) throw new Error(data?.error || "Lecturer creation failed.");

        alert("Lecturer created successfully!");
        form.reset();
        await loadUsers();
    } catch (error) {
        console.error("Create Lecturer error:", error);
        alert("Failed to create Lecturer: " + error.message);
    } finally {
        button.disabled = false;
        button.textContent = "Create Lecturer";
    }
});

async function loadNotes() {
    const { data, error } = await eastcSupabase.from("lecture_notes").select("id, course_id");
    notes = error ? [] : (data || []);
}

function countNotes(courseId) {
    return notes.filter(function (n) { return n.course_id === courseId; }).length;
}

async function deleteLecturer(id, label) {
    if (!confirm("Delete lecturer " + label + "? This cannot be undone.")) return;
    try {
        const { data: s } = await eastcSupabase.auth.getSession();
        const token = s.session?.access_token;
        if (!token) throw new Error("Please login as Admin again.");

        const { data, error } = await eastcSupabase.functions.invoke("delete-lecturer", {
            body: { id },
            headers: { Authorization: "Bearer " + token }
        });
        if (error) {
            let reason = error.message;
            try { reason = (await error.context.json()).error || reason; } catch (e) {}
            throw new Error(reason);
        }
        if (!data?.success) throw new Error(data?.error || "Delete failed.");
        await loadUsers();
    } catch (err) {
        alert("Failed to delete lecturer: " + err.message);
    }
}

// ---------- Stats ----------
function updateStats() {
    const students = studentTotal === null ? "—" : studentTotal;
    const lects = studentTotal === null ? "—" : lecturers.length;

    document.getElementById("courseCount").textContent = courses.length;
    document.getElementById("noteCount").textContent = notes.length;
    document.getElementById("reportNotes").textContent = notes.length;
    document.getElementById("reportCourses").textContent = courses.length;
    document.getElementById("studentCount").textContent = students;
    document.getElementById("reportStudents").textContent = students;
    document.getElementById("lecturerCount").textContent = lects;
    document.getElementById("reportLecturers").textContent = lects;
}

// ---------- Logout (used by onclick in the HTML) ----------
async function logout() {
    await eastcSupabase.auth.signOut();
    window.location.href = "login.html";
}

(async function startDashboard() {
    if (!(await checkAdmin())) return;
    await Promise.all([loadCourses(), loadUsers()]);
})();