(function () {
  "use strict";

  function close(toggle, actions) {
    actions.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
  }

  function init() {
    var toggle = document.querySelector(".nav-toggle");
    var actions = document.getElementById("headerActions");
    if (!toggle || !actions) return;

    toggle.addEventListener("click", function () {
      var open = actions.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    actions.addEventListener("click", function (e) {
      if (e.target.closest("a")) close(toggle, actions);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" || e.key === "Esc") close(toggle, actions);
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth >= 640) close(toggle, actions);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();