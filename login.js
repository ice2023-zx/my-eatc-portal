const loginForm = document.getElementById("loginForm");
const roleSelect = document.getElementById("role");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const showPassword = document.getElementById("showPassword");
const loginButton = loginForm.querySelector('button[type="submit"]');

// If already signed in, go straight to the right dashboard
(async function redirectIfLoggedIn() {
    const { data } = await eastcSupabase.auth.getSession();
    if (!data.session) return;

    const { data: profile } = await eastcSupabase
        .from("profiles").select("role").eq("id", data.session.user.id).single();

    if (profile?.role === "admin") window.location.href = "admin-dashboard.html";
    else if (profile?.role === "lecturer") window.location.href = "lecturer-dashboard.html";
})();

showPassword.addEventListener("change", function () {
    passwordInput.type = showPassword.checked ? "text" : "password";
});

loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const role = roleSelect.value;
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!role) {
        alert("Please select an account type.");
        return;
    }

    if (!email || !password) {
        alert("Please enter your email and password.");
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Please wait...";

    try {
        const { data, error } = await eastcSupabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        const { data: profile, error: profileError } = await eastcSupabase
            .from("profiles").select("role").eq("id", data.user.id).single();

        if (profileError || !profile) {
            await eastcSupabase.auth.signOut();
            throw new Error("Account role not found. Contact Admin.");
        }
        if (profile.role !== role) {
            await eastcSupabase.auth.signOut();
            throw new Error("Incorrect role selected.");
        }

        window.location.href = profile.role === "admin"
            ? "admin-dashboard.html"
            : "lecturer-dashboard.html";
    } catch (error) {
        alert(error.message || "Login failed.");
        loginButton.disabled = false;
        loginButton.textContent = "LOGIN";
    }
});