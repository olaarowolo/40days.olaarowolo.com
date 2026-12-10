<!DOCTYPE html>
<html lang="en">
<head>
@php($isSpa = $__env->hasSection('spa'))
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
@if($isSpa)
<meta http-equiv="Cache-Control" content="no-store, no-cache, must-revalidate, max-age=0">
<meta http-equiv="Pragma" content="no-cache">
<meta http-equiv="Expires" content="0">
@endif

{{-- SEO --}}
<title>@yield('title', '40 Days Purpose Driven Life | Daily Reflection Tracker by Dr. Ola Arowolo')</title>
<meta name="description" content="@yield('description', 'Join the 40 Days Purpose Driven Life journey - a daily reflection tracker built on Dr. Olasunkanmi Arowolo\'s Transformation Tables. Build your streak, reflect daily, and grow with mentor support.')">
<meta name="keywords" content="@yield('keywords', '40 days purpose driven life, daily reflection tracker, transformation tables, Dr Ola Arowolo, leadership programme, John Maxwell, personal growth, streak tracker')">
<meta name="author" content="Dr. Olasunkanmi Arowolo">
<meta name="robots" content="index, follow">
<meta name="theme-color" content="#D97706">
<link rel="canonical" href="{{ url()->current() }}">

{{-- Open Graph --}}
<meta property="og:type" content="website">
<meta property="og:site_name" content="40 Days Purpose Driven Life">
<meta property="og:title" content="@yield('og_title', '40 Days Purpose Driven Life | Daily Reflection Tracker')">
<meta property="og:description" content="@yield('og_description', 'A 40-day guided journey of daily reflections, streaks, and mentor accountability - built on Dr. Ola Arowolo\'s Transformation Tables.')">
<meta property="og:url" content="{{ url()->current() }}">
<meta property="og:image" content="{{ asset('og-cover.jpg') }}">
<meta property="og:locale" content="en_GB">

{{-- Twitter --}}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="@yield('og_title', '40 Days Purpose Driven Life | Daily Reflection Tracker')">
<meta name="twitter:description" content="@yield('og_description', 'A 40-day guided journey of daily reflections, streaks, and mentor accountability - built on Dr. Ola Arowolo\'s Transformation Tables.')">
<meta name="twitter:image" content="{{ asset('og-cover.jpg') }}">

<link rel="icon" type="image/svg+xml" href="{{ asset('favicon.svg') }}">
<link rel="icon" type="image/png" sizes="32x32" href="{{ asset('favicon-32x32.png') }}">
<link rel="apple-touch-icon" sizes="180x180" href="{{ asset('apple-touch-icon.png') }}">
@if($isSpa)
<script>window.HTTP_API_BASE = "/api/server";</script>
@endif
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@300;400;500;600;700&family=Varela+Round&display=swap" rel="stylesheet">
@php($cssV = is_file(public_path('css/app.css')) ? filemtime(public_path('css/app.css')) : '1')
@php($jsV = is_file(public_path('js/app.js')) ? filemtime(public_path('js/app.js')) : '1')
<link rel="stylesheet" href="{{ asset('css/app.css') }}?v={{ $cssV }}">
@stack('head')
</head>
<body>

@include('app.partials.header', ['spa' => $isSpa])

@foreach (['home', 'messages', 'auth', 'mentee', 'blackpage', 'settings', 'mentor', 'email'] as $page)
@if($isSpa)
@include('app.partials.' . $page)
@endif
@endforeach

@yield('content')

</div>{{-- closes .wrap opened in the header partial --}}

@if($isSpa)
@include('app.partials.overlays')

<script src="{{ asset('js/app.js') }}?v={{ $jsV }}" defer></script>
@else
<script>
(function(){
  "use strict";
  var toggle = document.querySelector(".nav-toggle"),
      closeBtn = document.querySelector(".nav-close"),
      actions = document.getElementById("headerActions"),
      backdrop = document.getElementById("navBackdrop");
  function setDrawer(open){
    if(actions) actions.classList.toggle("is-open", open);
    if(backdrop) backdrop.classList.toggle("is-open", open);
    if(toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if(toggle) toggle.addEventListener("click", function(){
    setDrawer(!(actions && actions.classList.contains("is-open")));
  });
  if(closeBtn) closeBtn.addEventListener("click", function(){ setDrawer(false); });
  if(backdrop) backdrop.addEventListener("click", function(){ setDrawer(false); });
  // Static pages have no SPA router: send nav links to the tracker.
  var links = document.querySelectorAll("[data-nav]");
  for(var i = 0; i < links.length; i++){
    links[i].addEventListener("click", function(e){
      e.preventDefault();
      window.location.href = {{ json_encode(url('/')) }};
    });
  }
})();
</script>
@endif

@include('app.partials.footer', ['spa' => $isSpa])
</body>
</html>
