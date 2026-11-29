// Keep a recoverable screen even when a module fails to download or evaluate.
try {
 await import('./app.js');
} catch (error) {
 console.error('The mountain could not load:', error);
 document.body.dataset.ready='error';
 const loading=document.getElementById('loading');
 loading.classList.add('error');
 loading.querySelector('h1').textContent='The mountain is out of reach.';
 document.getElementById('load-message').textContent='A game file could not load. Check your connection, then try again. Once the mountain has loaded, you can also play offline.';
 const retry=document.getElementById('reload-game');
 retry.hidden=false;
 retry.onclick=()=>location.reload();
}
