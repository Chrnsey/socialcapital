// ===========================================================================
// Makes the pop-up forms work without a mouse.
//
// The pages open and close a pop-up by adding or removing the class "active".
// This watches for that and does the rest: tells a screen reader it is a
// dialog, moves the cursor into it, keeps Tab inside it, closes it on Escape,
// and puts the cursor back where it was afterwards.
// ===========================================================================
(function () {
  var CAN_FOCUS = 'a[href], button:not([disabled]), input:not([type=hidden]):not([tabindex="-1"]), select, textarea';

  document.querySelectorAll(".modal-overlay").forEach(function (overlay) {
    var box = overlay.querySelector(".modal");
    if (!box) return;
    var heading = box.querySelector("h2, h3");
    var cross = box.querySelector(".modal-close");
    var cameFrom = null;
    var wasOpen = false;

    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    if (heading) {
      if (!heading.id) heading.id = overlay.id + "Title";
      box.setAttribute("aria-labelledby", heading.id);
    }
    if (cross) { cross.type = "button"; cross.setAttribute("aria-label", "Close"); }

    function reachable() {
      return Array.prototype.filter.call(box.querySelectorAll(CAN_FOCUS), function (n) {
        return n.offsetParent !== null && !n.closest('[aria-hidden="true"]');
      });
    }

    new MutationObserver(function () {
      var open = overlay.classList.contains("active");
      if (open === wasOpen) return;
      wasOpen = open;
      if (open) {
        cameFrom = document.activeElement;
        var first = reachable().filter(function (n) { return n !== cross; })[0] || cross;
        if (first) first.focus();
      } else if (cameFrom && cameFrom.focus) {
        cameFrom.focus();
      }
    }).observe(overlay, { attributes: true, attributeFilter: ["class"] });

    document.addEventListener("keydown", function (event) {
      if (!wasOpen) return;
      if (event.key === "Escape") { overlay.classList.remove("active"); return; }
      if (event.key !== "Tab") return;
      var all = reachable();
      if (!all.length) return;
      var edge = event.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === edge || !box.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? all[all.length - 1] : all[0]).focus();
      }
    });
  });

  // <a href="#"> used as a button jumps the page to the top as well.
  document.addEventListener("click", function (event) {
    if (event.target.closest('a[href="#"]')) event.preventDefault();
  });
})();
