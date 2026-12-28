(function(){
  if(/[?&]embed=1/.test(location.search)){
    var l=document.createElement('link');l.rel='stylesheet';l.href='/assets/embed.css';document.head.appendChild(l);
    var out=function(a){
      var h=a.getAttribute('href');
      if(!h||h.charAt(0)==='#'||a.hasAttribute('download'))return;
      var u;try{u=new URL(h,location.href)}catch(e){return}
      if(!/^https?:$/.test(u.protocol))return;
      if(u.hash&&u.origin===location.origin&&u.pathname===location.pathname)return;
      var ours=u.origin===location.origin||u.hostname==='kelvarionworks.com';
      a.target='_blank';
      a.rel=ours?'noopener nofollow':'noopener';
      if(ours){u.searchParams.set('utm_source','embed');a.href=u.href}
    };
    document.addEventListener('DOMContentLoaded',function(){[].forEach.call(document.querySelectorAll('a[href]'),out)});
    document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a)out(a)},true);
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button[data-copy]');if(!b)return;
    var t=document.getElementById(b.getAttribute('data-copy'));if(!t)return;
    var done=function(){b.textContent='Copied'};
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t.textContent).then(done,function(){sel(t)})}else{sel(t)}
    function sel(n){var r=document.createRange();r.selectNodeContents(n);var s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Press Ctrl+C to copy'}
  });
})();
