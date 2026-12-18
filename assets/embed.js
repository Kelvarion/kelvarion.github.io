(function(){
  if(/[?&]embed=1/.test(location.search)){
    var l=document.createElement('link');l.rel='stylesheet';l.href='/assets/embed.css';document.head.appendChild(l);
    document.addEventListener('DOMContentLoaded',function(){[].forEach.call(document.querySelectorAll('a[href]'),function(a){a.target='_blank';a.rel='noopener'})});
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button[data-copy]');if(!b)return;
    var t=document.getElementById(b.getAttribute('data-copy'));if(!t)return;
    var done=function(){b.textContent='Copied'};
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t.textContent).then(done,function(){sel(t)})}else{sel(t)}
    function sel(n){var r=document.createRange();r.selectNodeContents(n);var s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Press Ctrl+C to copy'}
  });
})();
