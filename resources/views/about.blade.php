@extends('layouts.app')

@section('title', 'About the Journey | 40 Days Purpose Driven Life')
@section('description', 'What the 40 Days Purpose Driven Life journey is, how the daily reflections work, and how to join with or without a mentor invite. One page a day for forty days.')
@section('keywords', '40 days purpose driven life, about the journey, daily devotional tracker, mentor accountability, daily reflection journal, Dr Ola Arowolo, transformation tables, join the journey')
@section('og_title', 'About the Journey | 40 Days Purpose Driven Life')
@section('og_description', 'A 40-day guided journey of daily reflections, streaks, and mentor accountability - built on Dr. Ola Arowolo\'s Transformation Tables.')

@push('head')
@php
    $aboutJsonLd = [
        '@context' => 'https://schema.org',
        '@graph' => [
            [
                '@type' => 'WebPage',
                'name' => 'About the Journey | 40 Days Purpose Driven Life',
                'description' => 'What the 40 Days Purpose Driven Life journey is, how the daily reflections work, and how to join with or without a mentor invite.',
                'url' => url()->current(),
                'isPartOf' => [
                    '@type' => 'WebSite',
                    'name' => '40 Days Purpose Driven Life',
                    'url' => url('/'),
                ],
                'about' => [
                    '@type' => 'Course',
                    'name' => '40 Days Purpose Driven Life',
                    'description' => "A 40-day guided devotional journey of daily reflections with mentor accountability, built on Dr. Olasunkanmi Arowolo's Transformation Tables.",
                    'provider' => [
                        '@type' => 'Person',
                        'name' => 'Dr. Olasunkanmi Arowolo',
                    ],
                ],
            ],
            [
                '@type' => 'FAQPage',
                'mainEntity' => [
                    [
                        '@type' => 'Question',
                        'name' => 'Do I need an invite to join?',
                        'acceptedAnswer' => ['@type' => 'Answer', 'text' => 'No. You can create your account directly, or use the invite link your mentor sends you to be placed in their group.'],
                    ],
                    [
                        '@type' => 'Question',
                        'name' => 'What do I need?',
                        'acceptedAnswer' => ['@type' => 'Answer', 'text' => "An email address and a 4-6 digit PIN you choose. Each day's reflection takes about 15 minutes."],
                    ],
                    [
                        '@type' => 'Question',
                        'name' => 'Who can read my reflections?',
                        'acceptedAnswer' => ['@type' => 'Answer', 'text' => 'Only you and your mentor. The only thing that goes public is what you choose to share on the Black Page.'],
                    ],
                    [
                        '@type' => 'Question',
                        'name' => 'What if I miss a day?',
                        'acceptedAnswer' => ['@type' => 'Answer', 'text' => 'Ask your mentor to approve a backdate, then fill the missed day. The journey is a fixed 40-day window, so keep an eye on your streak.'],
                    ],
                ],
            ],
        ],
    ];
@endphp
<script type="application/ld+json">{!! json_encode($aboutJsonLd, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) !!}</script>
<style>
  .about-lede{font-size:1.15rem;max-width:640px;margin:0 0 var(--space-sm)}
  .about-sub{color:var(--color-muted-foreground);max-width:640px}
  .about-section{margin-top:var(--space-2xl)}
  .about-section > h2{font-size:1.35rem;margin-bottom:var(--space-md)}
  .about-steps{list-style:none;counter-reset:about-steps;margin:0;padding:0;display:grid;gap:var(--space-lg)}
  .about-steps li{counter-increment:about-steps;display:flex;gap:var(--space-md);align-items:flex-start}
  .about-steps li::before{
    content:counter(about-steps);flex:0 0 auto;display:grid;place-items:center;
    width:32px;height:32px;border-radius:10px;font-family:var(--font-heading);
    background:linear-gradient(135deg,var(--color-secondary),var(--color-primary));color:#fff;
  }
  .about-steps h3{font-size:1rem;margin-bottom:2px}
  .about-steps p{margin:0;font-size:.92rem;color:var(--color-muted-foreground)}
  .about-faq dt{font-weight:700;margin-top:var(--space-md)}
  .about-faq dd{margin:var(--space-xs) 0 0;color:var(--color-muted-foreground);font-size:.92rem;max-width:640px}
</style>
@endpush

@section('content')
<section class="about-section" style="margin-top:var(--space-lg)">
  <h1 style="font-size:1.9rem;margin-bottom:var(--space-sm)">Forty days. One page a day.</h1>
  <p class="about-lede">The 40 Days Purpose Driven Life tracker is a guided daily devotional built on Dr. Olasunkanmi Arowolo's Transformation Tables. Each day you read, reflect in your private journal, and share your step for tomorrow &ndash; with a mentor walking alongside you.</p>
  <div class="actions" style="margin-top:var(--space-md)">
    <a class="btn btn-primary" href="{{ url('/') }}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      Begin the journey
    </a>
  </div>
</section>

<section class="about-section">
  <h2>How the journey works</h2>
  <ol class="about-steps">
    <li>
      <div>
        <h3>Read the day's passage</h3>
        <p>One chapter of the ebook each day. Day 1 starts the day you sign up (or on the start date your mentor sets).</p>
      </div>
    </li>
    <li>
      <div>
        <h3>Reflect in your journal</h3>
        <p>Answer three questions: What is God saying to me? How can I apply this today? And your step for tomorrow &ndash; plus any other reflections.</p>
      </div>
    </li>
    <li>
      <div>
        <h3>Keep your streak</h3>
        <p>One page per calendar day builds your streak. Miss a day? Your mentor can approve a catch-up so you can fill a past day.</p>
      </div>
    </li>
    <li>
      <div>
        <h3>Share your step</h3>
        <p>Optionally post your &ldquo;step for tomorrow&rdquo; to the Black Page &ndash; a shared wall where fellow travellers encourage one another.</p>
      </div>
    </li>
  </ol>
</section>

<section class="about-section">
  <h2>You don't walk it alone</h2>
  <p class="about-sub">Every mentee is paired with a mentor who reviews each day's reflection. Your mentor can leave comments on any day &ndash; and you can reply right in the thread &ndash; add written remarks, approve missed-day catch-ups, and nudge you with email reminders if you fall quiet. Sign in with a PIN, or request a one-time login link by email.</p>
</section>

<section class="about-section">
  <h2>Good to know</h2>
  <dl class="about-faq">
    <dt>Do I need an invite to join?</dt>
    <dd>No. You can create your account directly, or use the invite link your mentor sends you to be placed in their group.</dd>
    <dt>What do I need?</dt>
    <dd>An email address and a 4&ndash;6 digit PIN you choose. Each day's reflection takes about 15 minutes.</dd>
    <dt>Who can read my reflections?</dt>
    <dd>Only you and your mentor. The only thing that goes public is what you choose to share on the Black Page.</dd>
    <dt>What if I miss a day?</dt>
    <dd>Ask your mentor to approve a backdate, then fill the missed day. The journey is a fixed 40-day window, so keep an eye on your streak.</dd>
  </dl>
</section>

<section class="about-section">
  <div class="actions" style="margin-top:0">
    <a class="btn btn-primary" href="{{ url('/') }}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      Begin the journey
    </a>
  </div>
</section>
@endsection
