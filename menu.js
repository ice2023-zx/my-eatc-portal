// Hamburger menu (home page)
(function () {
    const toggle = document.getElementById("menuToggle");
    const menu = document.getElementById("siteMenu");

    function setOpen(open) {
        menu.classList.toggle("open", open);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }

    toggle.addEventListener("click", function () {
        setOpen(!menu.classList.contains("open"));
    });

    // Close after choosing a link, clicking outside, or pressing Escape
    document.addEventListener("click", function (event) {
        if (event.target.closest("#menuToggle")) return;
        if (event.target.closest("#siteMenu a") || !event.target.closest("#siteMenu")) setOpen(false);
    });
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") setOpen(false);
    });
})();
