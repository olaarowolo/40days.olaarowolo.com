<!DOCTYPE html>
<html lang="en">
<head>
<base target="_top">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
<meta http-equiv="Cache-Control" content="no-store, no-cache, must-revalidate, max-age=0">
<meta http-equiv="Pragma" content="no-cache">
<meta http-equiv="Expires" content="0">

{{-- SEO --}}
<title>40 Days Purpose Driven Life | Daily Reflection Tracker by Dr. Ola Arowolo</title>
<meta name="description" content="Join the 40 Days Purpose Driven Life journey - a daily reflection tracker built on Dr. Olasunkanmi Arowolo's Transformation Tables. Build your streak, reflect daily, and grow with mentor support.">
<meta name="keywords" content="40 days purpose driven life, daily reflection tracker, transformation tables, Dr Ola Arowolo, leadership programme, John Maxwell, personal growth, streak tracker">
<meta name="author" content="Dr. Olasunkanmi Arowolo">
<meta name="robots" content="index, follow">
<meta name="theme-color" content="#D97706">
<link rel="canonical" href="{{ url()->current() }}">

{{-- Open Graph --}}
<meta property="og:type" content="website">
<meta property="og:site_name" content="40 Days Purpose Driven Life">
<meta property="og:title" content="40 Days Purpose Driven Life | Daily Reflection Tracker">
<meta property="og:description" content="A 40-day guided journey of daily reflections, streaks, and mentor accountability - built on Dr. Ola Arowolo's Transformation Tables.">
<meta property="og:url" content="{{ url()->current() }}">
<meta property="og:image" content="{{ asset('og-cover.jpg') }}">
<meta property="og:locale" content="en_GB">

{{-- Twitter --}}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="40 Days Purpose Driven Life | Daily Reflection Tracker">
<meta name="twitter:description" content="A 40-day guided journey of daily reflections, streaks, and mentor accountability - built on Dr. Ola Arowolo's Transformation Tables.">
<meta name="twitter:image" content="{{ asset('og-cover.jpg') }}">

<link rel="icon" type="image/svg+xml" href="{{ asset('favicon.svg') }}">
<link rel="icon" type="image/png" sizes="32x32" href="{{ asset('favicon-32x32.png') }}">
<link rel="apple-touch-icon" sizes="180x180" href="{{ asset('apple-touch-icon.png') }}">
<script>window.HTTP_API_BASE = "/api/server";</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@300;400;500;600;700&family=Varela+Round&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{{ asset('css/app.css') }}">
</head>
<body>

@include('app.partials.header')

@foreach (['home', 'messages', 'auth', 'mentee', 'blackpage', 'settings', 'mentor', 'email'] as $page)
@include('app.partials.' . $page)
@endforeach

</div>{{-- closes .wrap opened in the header partial --}}

@include('app.partials.overlays')

<script src="{{ asset('js/app.js') }}" defer></script>

@include('app.partials.footer')
</body>
</html>
