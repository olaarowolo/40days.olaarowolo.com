<!DOCTYPE html>
<html lang="en">
<head>
<base target="_top">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
<meta http-equiv="Cache-Control" content="no-store, no-cache, must-revalidate, max-age=0">
<meta http-equiv="Pragma" content="no-cache">
<meta http-equiv="Expires" content="0">
<title>40 Days Purpose Driven Life Tracker</title>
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
