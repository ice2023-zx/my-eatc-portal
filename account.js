// Change-password form (admin and lecturer dashboards)
(function () {
    const form = document.getElementById("passwordForm");
    if (!form) return;

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const newPassword = document.getElementById("newPassword").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        if (newPassword.length < 10) {
            alert("Password must have at least 10 characters.");
            return;
        }
        if (newPassword !== confirmPassword) {
            alert("Passwords do not match.");
            return;
        }

        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = "Updating...";

        const { error } = await eastcSupabase.auth.updateUser({ password: newPassword });

        button.disabled = false;
        button.textContent = "Update password";

        if (error) {
            alert("Could not update password: " + error.message);
            return;
        }
        form.reset();
        alert("Password updated successfully!");
    });
})();