// Click-to-load video: nothing from YouTube is requested until the visitor presses Play.
document.querySelectorAll(".vid-play").forEach(function (b) {
  b.addEventListener("click", function () {
    var w = b.parentNode, f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + w.dataset.vid + "?autoplay=1&rel=0";
    f.title = w.dataset.title;
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.allowFullscreen = true;
    f.className = "vid-frame";
    w.replaceChildren(f);
  });
});
