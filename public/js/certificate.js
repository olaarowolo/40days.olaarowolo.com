(function(){
  "use strict";
  function $(id){ return document.getElementById(id); }

  function savePng(){
    var btn = $("savePngBtn");
    if(!btn) return;
    if(typeof html2canvas !== "function"){
      window.alert("The image tool could not be loaded. Please use Print / save as PDF instead.");
      return;
    }
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "Saving…";
    html2canvas(document.querySelector(".cert"), {
      scale: 2,
      useCORS: true,
      backgroundColor: "#FFFBEB"
    }).then(function(canvas){
      return new Promise(function(resolve){ canvas.toBlob(resolve, "image/png"); });
    }).then(function(blob){
      if(!blob) throw new Error("empty");
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "certificate-" + (btn.getAttribute("data-code") || "download") + ".png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
      btn.disabled = false; btn.textContent = label;
    }).catch(function(){
      btn.disabled = false; btn.textContent = label;
      window.alert("Could not save the image. Please use Print / save as PDF instead.");
    });
  }

  var btn = $("savePngBtn");
  if(btn) btn.addEventListener("click", savePng);
})();
