<!DOCTYPE html><html><head><title>40-Day Mentee Tracker</title></head><body>
<h1>40-Day Mentee Tracker</h1>
<form id="signin"><input name="email" type="email" placeholder="Email"><input name="password" type="password" placeholder="PIN"><button>Sign in</button></form>
<script>
document.getElementById('signin').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const r=await fetch('/api/auth/signin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f.get('email'),password:f.get('password')})});const j=await r.json();alert(JSON.stringify(j));};
</script></body></html>
