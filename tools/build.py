#!/usr/bin/env python3
"""Builds the static WonderDraw pages into ../public.

Edit the page bodies below, then run:  python3 tools/build.py
Header, footer, fonts and meta tags are shared so every page stays consistent.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / "public"
SITE = "https://wonderdraw.shopluckybears.com"
CLUB6_ENDS = "2027-01-01T05:59:00Z"      # CLUB6 code expires Dec 31, 11:59 PM Central
GIFT_XMAS = "2026-12-25T14:00:00Z"       # "Christmas morning" gift start (8 AM Central)
XMAS_ENDS = "2026-12-06T05:59:00Z"       # Christmas order-by Dec 5
PORTAL = "https://billing.stripe.com/p/login/6oU6oI7MEfzX2qT4P21sQ01"
EMAIL = "hello@shopluckybears.com"

NAV = [("/#how-it-works", "How it works"), ("/#packages", "Prices"), ("/club", "Club"),
       ("/keepsakes", "Keepsakes"), ("/guides", "Guides"), ("/contact", "Contact")]


def head(title, desc, path, noindex=False, extra=""):
    full = f"{title} | WonderDraw" if title != "WonderDraw" else "WonderDraw: your child's drawing, brought to life"
    robots = '<meta name="robots" content="noindex, nofollow">' if noindex else ""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{full}</title>
<meta name="description" content="{desc}">
{robots}
<link rel="canonical" href="{SITE}{path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="WonderDraw by Luckey Bear Creations">
<meta property="og:title" content="{full}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}/images/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#fbf7ef">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Figtree:wght@400;600;700&family=Fraunces:opsz,wght,SOFT@9..144,600..700,50..100&display=swap">
<link rel="stylesheet" href="/styles.css">
<script src="/site.js" defer></script>
{extra}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
"""


def notice():
    return f"""<div class="notice" data-until="{CLUB6_ENDS}"><span data-until="{XMAS_ENDS}">For Christmas, order by <b>December 5</b>, or <a href="/gift">gift the Club</a>. </span><span>Club's first month is <b>$6</b> through Dec 31. <a href="/club">See the Club</a></span></div>
"""


def header(active=""):
    links = "".join(
        f'<a href="{h}"{" aria-current=\"page\"" if h == active else ""}>{t}</a>' for h, t in NAV)
    return f"""<header class="site-header"><div class="wrap">
<a class="brand" href="/"><img src="/images/logo-256.webp" alt="" width="44" height="44"><span>WonderDraw<small>by Luckey Bear Creations</small></span></a>
<button class="menu-toggle" aria-expanded="false" aria-controls="nav">Menu</button>
<nav id="nav" class="nav" aria-label="Main">{links}<a class="btn btn-primary btn-small" href="/#packages">Start an order</a></nav>
</div></header>
"""


def footer():
    return f"""<footer class="site-footer"><div class="wrap">
<div class="foot">
  <div>
    <div class="foot-brand"><img src="/images/logo-256.webp" alt="Luckey Bear Creations logo" width="72" height="72" loading="lazy">
      <div><p><b>WonderDraw</b> is a small family art service from Luckey Bear Creations LLC in Minot, North Dakota. Every piece is checked by a real person before it reaches you.</p>
      <p class="fine">Questions? <a href="mailto:{EMAIL}">{EMAIL}</a></p></div></div>
    <div class="foot-sites"><a href="https://shopluckybears.com">shopluckybears.com</a><a href="https://luckybeartap.com">luckybeartap.com</a></div>
  </div>
  <div><h4>WonderDraw</h4><ul>
    <li><a href="/#how-it-works">How it works</a></li><li><a href="/#packages">Packages &amp; prices</a></li>
    <li><a href="/club">WonderDraw Club</a></li><li><a href="/keepsakes">Canvas &amp; mug keepsakes</a></li>
    <li><a href="/guides">Guides for parents</a></li></ul></div>
  <div><h4>Help</h4><ul>
    <li><a href="/contact">Contact &amp; support</a></li><li><a href="{PORTAL}">Manage Club membership</a></li>
    <li><a href="/privacy-consent">Privacy &amp; guardian consent</a></li><li><a href="/terms">Terms &amp; order expectations</a></li></ul></div>
</div>
<div class="foot-bottom"><p class="fine">&copy; 2026 Luckey Bear Creations LLC</p><p class="fine">Payments are handled by Stripe. We never see your card number.</p></div>
</div></footer>
<a class="gus-home-badge" href="https://www.shopluckybears.com/gus" title="Back to Gus' card"><img src="/home-badge.webp" alt="" width="36" height="36"><span>Gus' card</span></a>
</body>
</html>
"""


def page(path, title, desc, body, active="", noindex=False, extra="", show_notice=True):
    html = head(title, desc, path, noindex, extra) + (notice() if show_notice else "") + header(active) + f'<main id="main">\n{body}\n</main>\n' + footer()
    out = ROOT / (("index" if path == "/" else path.strip("/")) + ".html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html)
    return path


PAGES = []

# ------------------------------------------------------------------ home
FAQ = [
    ("How do I send the drawing?", "Right after checkout you land on an upload page. Snap a photo of the drawing, pick a style, tell us the story behind it, and send. If that page doesn't open for any reason, just reply to your Stripe receipt email with the photo."),
    ("What kind of photo works best?", "A flat phone photo in daylight, filling the frame, with no shadows across the paper. JPG, PNG, WEBP or HEIC up to 15 MB. Our photo guide has seven quick tips."),
    ("How is the art made?", "We use AI image tools to turn the drawing into finished art, then a real person at Luckey Bear Creations checks every piece. If it doesn't look like your child's drawing anymore, we redo it before you ever see it."),
    ("How long does it take?", "You'll get a private proof within 5 business days of sending the drawing."),
    ("Is it too late for Christmas?", "Not for the Club. Gift the Club and pick Christmas morning as the start, and the family gets their first upload link at 8 AM Central on December 25. For a single drawing, the proof comes within 5 business days of sending it, so it may not be ready by Christmas, and there isn't time left to print a canvas or mug.", GIFT_XMAS),
    ("What if we want changes?", "Magic Reveal includes 1 round of changes and the Big Imagination Bundle includes 2. Club members get 1 round each month. Tell us what to change in plain words on the proof page."),
    ("Is my child's drawing kept private?", "Yes. Drawings, stories and proofs are private by default and only used to make your order. We never post a child's art anywhere unless a parent says yes separately."),
    ("Can I give it as a gift?", "Yes. After checkout you can email the upload link to grandma, an aunt or whoever has the drawing. They upload it, and they get the reveal."),
    ("Can we use the art for a business?", "Packages are for personal family use. Ask us first for anything commercial."),
]
# An optional third item is a date after which that question hides (site.js handles data-until).
FAQ = [f if len(f) == 3 else (*f, None) for f in FAQ]
faq_html = "".join(f'<details{f" data-until=\"{u}\"" if u else ""}><summary>{q}</summary><p>{a}</p></details>' for q, a, u in FAQ)
faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
    {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a, u in FAQ if not u]}
biz_ld = {"@context": "https://schema.org", "@type": "Service", "name": "WonderDraw",
          "serviceType": "Custom art from children's drawings",
          "provider": {"@type": "Organization", "name": "Luckey Bear Creations LLC", "url": "https://shopluckybears.com",
                       "address": {"@type": "PostalAddress", "addressLocality": "Minot", "addressRegion": "ND", "addressCountry": "US"},
                       "email": EMAIL},
          "areaServed": "US",
          "offers": [
              {"@type": "Offer", "name": "Spark Sketch", "price": "24.00", "priceCurrency": "USD"},
              {"@type": "Offer", "name": "Magic Reveal", "price": "49.00", "priceCurrency": "USD"},
              {"@type": "Offer", "name": "Big Imagination Bundle", "price": "79.00", "priceCurrency": "USD"},
              {"@type": "Offer", "name": "WonderDraw Club", "price": "19.00", "priceCurrency": "USD"}]}
ld = f'<script type="application/ld+json">{json.dumps(biz_ld)}</script><script type="application/ld+json">{json.dumps(faq_ld)}</script>'

HOME = f"""
<section class="hero"><div class="wrap hero-grid">
  <div>
    <p class="hand">The fridge drawing, all grown up</p>
    <h1>Your kid drew it. We make it <span class="squiggle">look like the book</span> they imagined.</h1>
    <p class="lead">Send us a photo of your child's drawing. We turn it into finished, frame-worthy art that still looks like <em>their</em> picture, and you see a private proof before anything is final.</p>
    <div class="cta-row"><a class="btn btn-primary" href="#packages">See prices, from $24</a><a class="btn btn-ghost" href="#how-it-works">How it works</a></div>
    <ul class="trust"><li>Proof in 5 business days</li><li>Checked by a real person</li><li>Private by default</li></ul>
  </div>
  <div class="polaroids" aria-label="Example of a drawing and the finished art">
    <figure class="polaroid one"><span class="tape"></span><span class="example-tag">Example</span><img src="/images/example-drawing.svg" alt="Example crayon drawing of a brown dog named Biscuit" width="600" height="600"><figcaption>the drawing</figcaption></figure>
    <figure class="polaroid two"><span class="tape"></span><img src="/images/example-art.svg" alt="The same dog painted in a storybook style" width="600" height="600" loading="lazy"><figcaption>the art</figcaption></figure>
  </div>
</div></section>

<section id="how-it-works" class="section band"><div class="wrap">
  <p class="hand">Four steps, no app to download</p>
  <h2>How it works</h2>
  <ol class="steps">
    <li><h3>Pick a package</h3><p>Choose one below and pay securely with Stripe.</p></li>
    <li><h3>Send the drawing</h3><p>Snap a photo, pick a style and tell us the story behind it. Takes about two minutes.</p></li>
    <li><h3>See your proof</h3><p>Within 5 business days you get a private before-and-after reveal to look over with your kid.</p></li>
    <li><h3>Keep it forever</h3><p>Approve it and download the full-size art. Add a canvas or mug if you like.</p></li>
  </ol>
</div></section>

<section id="packages" class="section"><div class="wrap">
  <p class="hand">One drawing, or four every month</p>
  <h2>Packages &amp; prices</h2>
  <p class="lead">Every package starts with a private, watermarked proof. You only get final files once you're happy.</p>
  <div class="card picker" id="pkg-picker">
    <p class="hand">Not sure which one? Tap your answers.</p>
    <div data-step="who">
      <h3>Who is it for?</h3>
      <div class="taps"><button type="button" class="tap" data-a="family">Our family</button><button type="button" class="tap" data-a="gift">A gift for someone</button></div>
    </div>
    <div data-step="how" hidden>
      <h3>How much does the little artist draw?</h3>
      <div class="taps"><button type="button" class="tap" data-a="one">We have one drawing we love</button><button type="button" class="tap" data-a="lots">All the time</button></div>
    </div>
    <div data-step="want" hidden>
      <h3>What would you love most?</h3>
      <div class="taps"><button type="button" class="tap" data-a="spark">Just the finished art<small>$24</small></button><button type="button" class="tap" data-a="reveal"><em class="pick">Our pick</em>The art and a reveal video<small>$49</small></button><button type="button" class="tap" data-a="bundle">A whole scene around it<small>$79</small></button></div>
    </div>
    <div data-step="result" hidden>
      <p class="fine">Our pick for you</p>
      <h3 data-r="name"></h3>
      <p data-r="why"></p>
      <div class="cta-row"><a class="btn btn-primary" data-r="go" href="#packages">Choose it</a><button type="button" class="btn btn-ghost" data-restart>Start over</button></div>
    </div>
  </div>
  <div class="packages">
    <article class="pkg">
      <h3>Spark Sketch</h3><p class="price">$24</p><p class="fine">The simple one. Great for a first try.</p>
      <ul><li>One drawing, one art style</li><li>Private proof first</li><li>Full-size digital art to download</li></ul>
      <a class="btn" href="/go/spark">Choose Spark Sketch</a>
    </article>
    <article class="pkg featured"><span class="flag">Best for gifts</span>
      <h3>Magic Reveal</h3><p class="price">$49</p><p class="fine">The one that makes grandparents cry.</p>
      <ul><li>Everything in Spark Sketch</li><li>Before-and-after reveal video</li><li>1 round of changes</li></ul>
      <a class="btn btn-primary" href="/go/reveal">Choose Magic Reveal</a>
    </article>
    <article class="pkg">
      <h3>Big Imagination Bundle</h3><p class="price">$79</p><p class="fine">For the drawing that deserves a whole world.</p>
      <ul><li>Everything in Magic Reveal</li><li>A custom background scene you describe</li><li>Up to 2 rounds of changes</li></ul>
      <a class="btn" href="/go/bundle">Choose the Bundle</a>
    </article>
  </div>

  <div class="club" id="club">
    <div>
      <p class="hand">For kids who never stop drawing</p>
      <h2>WonderDraw Club</h2>
      <p>Up to four drawings turned into finished art every month. By December you've got a whole year of their imagination, in order.</p>
      <ul><li>Up to 4 drawings a month, each with a private proof</li><li>1 round of changes on each drawing</li><li>20% off canvases, mugs and other packages</li><li>Cancel anytime in two clicks</li></ul>
    </div>
    <div>
      <p class="price">$19 <small>/ month</small></p>
      <p data-until="{CLUB6_ENDS}">First month <b>$6</b> through Dec 31. The code <span class="coupon">CLUB6</span> is already applied when you join from this button.</p>
      <div class="cta-row"><a class="btn btn-sun" href="/go/club">Join the Club</a></div>
      <p class="fine"><a href="/club" style="color:#f3d38a">What's included</a> · <a href="/gift" style="color:#f3d38a">Give it as a gift</a> · <a href="{PORTAL}" style="color:#f3d38a">Manage membership</a></p>
    </div>
  </div>
</div></section>

<section class="section band"><div class="wrap grid-2">
  <div>
    <h2>Honest about how it's made</h2>
    <p>We use AI image tools to do the heavy lifting, because that's what lets us keep prices where families can say yes. But a tool doesn't know your kid. A person does.</p>
    <p>So every piece gets looked at by a real person at Luckey Bear Creations before you see it. If the dog has turned into a cat or the colors aren't theirs anymore, we fix it first.</p>
    <p><a href="/privacy-consent">How we keep drawings private</a></p>
  </div>
  <div class="card soft from-gus">
    <img src="/images/logo-256.webp" alt="" width="120" height="120" loading="lazy">
    <div><h3>Who's behind it</h3><p>WonderDraw is made by Gus and the small team at Luckey Bear Creations in Minot, North Dakota. We also make Lucky Bear tap bands and cards, and run the Lucky Bears shop.</p>
    <p class="sig">Gus</p></div>
  </div>
</div></section>

<section class="section"><div class="wrap grid-2">
  <div>
    <h2>Make it a gift</h2>
    <p>Grandparents, aunts, godparents: you can buy WonderDraw for a family and send them the upload link. They snap the drawing, you both get the reveal. Or give 3, 6 or 12 prepaid months of the Club.</p>
    <div class="cta-row"><a class="btn" href="/gift">Gift the Club</a><a class="btn btn-ghost" href="/guides/gift-ideas">Gift ideas</a></div>
  </div>
  <div>
    <h2>Then hang it up</h2>
    <p>Once you approve the art you can order a canvas ($39) or an 11oz mug ($24). Club members save 20%.</p>
    <div class="cta-row"><a class="btn" href="/keepsakes">See keepsakes</a></div>
  </div>
</div></section>

<section class="section band" id="faq"><div class="narrow">
  <h2>Questions parents ask</h2>
  <div class="faq">{faq_html}</div>
  <p class="cta-row"><a class="btn" href="/contact">Ask us something else</a></p>
</div></section>
"""
PAGES.append(page("/", "WonderDraw", "Turn your child's drawing into finished, frame-worthy art. Private proof in 5 business days, checked by a real person. From $24, or $19/month with the Club.", HOME, extra=ld))

# ------------------------------------------------------------------ gift the club
GIFTCLUB = f"""
<section class="section"><div class="narrow">
  <p class="crumbs"><a href="/">WonderDraw</a> / <a href="/club">Club</a> / Gift</p>
  <div id="gift-start">
    <p class="hand">The gift that keeps showing up</p>
    <h1>Gift the Club</h1>
    <p class="lead">Give a family a year of their kid's imagination. Each month we email them an upload link, they send up to four drawings, and we turn them into finished art. You pay once. Nothing renews, and they never need a card.</p>
    <form id="club-gift-form" class="stack" novalidate>
      <fieldset class="styles"><legend>How many months?</legend>
        <label class="style-opt"><input type="radio" name="plan" value="3" checked><span><b>3 months</b><br>$57</span></label>
        <label class="style-opt"><input type="radio" name="plan" value="6"><span><b>6 months</b><br>$114</span></label>
        <label class="style-opt"><input type="radio" name="plan" value="12"><span><b>12 months</b><br>$190 (save $38)</span></label>
      </fieldset>
      <label>Their first name<input type="text" name="toName" required maxlength="60" autocomplete="off"></label>
      <label>Their email <span class="field-hint">We send the upload links here.</span><input type="email" name="to" required maxlength="120" autocomplete="off"></label>
      <label>Your name <span class="field-hint">As they know you, like "Grandma Jo".</span><input type="text" name="from" required maxlength="60"></label>
      <label>A short note <span class="field-hint">Optional. Goes in their first email.</span><textarea name="note" maxlength="300" rows="3"></textarea></label>
      <fieldset class="styles"><legend>When should it start?</legend>
        <label class="style-opt"><input type="radio" name="start" value="now" checked><span>Right away</span></label>
        <label class="style-opt" data-until="{GIFT_XMAS}"><input type="radio" name="start" value="xmas"><span>Christmas morning</span></label>
      </fieldset>
      <p id="club-gift-error" class="error" role="alert"></p>
      <button class="btn btn-primary" type="submit">Continue to payment</button>
      <p class="fine">Secure checkout by Stripe. See the <a href="/terms">terms</a> for how Club gifts work.</p>
    </form>
  </div>
  <div id="gift-done" hidden>
    <p class="hand">Thank you!</p>
    <h1>Your gift is on its way</h1>
    <p class="lead">We just emailed you a confirmation. Their first upload link goes out on the start date you picked, then a new one each month.</p>
    <div class="cta-row"><a class="btn" href="/">Back to WonderDraw</a></div>
  </div>
  <h2>How it works for them</h2>
  <ul class="prose">
    <li><b>An email from you</b> with your note and their first upload link.</li>
    <li><b>Up to four drawings a month</b>, turned into finished art in one of four styles, each with a private proof and 1 round of changes.</li>
    <li><b>A 20% member code</b> for canvases and mugs, so the best ones can go on the wall.</li>
  </ul>
</div></section>
<script src="/gift.js" defer></script>
"""
PAGES.append(page("/gift", "Gift the Club", "Give WonderDraw Club as a gift: 3, 6 or 12 prepaid months of a child's drawings turned into art. One payment, nothing to renew.", GIFTCLUB, active="/club"))

# ------------------------------------------------------------------ club
CLUB = f"""
<section class="section"><div class="narrow">
  <p class="crumbs"><a href="/">WonderDraw</a> / Club</p>
  <p class="hand">Four drawings a month, every month</p>
  <h1>WonderDraw Club</h1>
  <p class="lead">Kids draw constantly. The Club turns up to four of those drawings into finished art each month, so you end the year with their imagination in a set instead of a recycling bin.</p>
  <div class="note" data-until="{CLUB6_ENDS}"><b>First month $6 through Dec 31.</b> Join from the button below and the code CLUB6 is already applied. After that it's $19 a month.</div>
  <div class="cta-row"><a class="btn btn-primary" href="/go/club">Join for $19/month</a><a class="btn" href="/gift">Give it as a gift</a><a class="btn btn-ghost" href="{PORTAL}">Already a member? Manage it</a></div>

  <h2>What you get each month</h2>
  <ul class="prose">
    <li><b>An upload link in your inbox</b> on your billing day. Send up to four drawings with it, one at a time, whenever they're ready.</li>
    <li><b>Finished art, checked by a person,</b> in your choice of four styles, with a private proof first.</li>
    <li><b>1 round of changes on each drawing</b> if something's not quite right.</li>
    <li><b>Your own 20% member code</b> for canvases, mugs and the other packages. It's in your welcome email.</li>
  </ul>

  <h2>Canceling is easy</h2>
  <p>Use <a href="{PORTAL}">Manage membership</a>, enter your email, and Stripe sends you a one-time link. Cancel there and you keep the month you've paid for. No calls, no emails, no guilt trip. You can also update your card or see receipts there.</p>

  <h2>Questions</h2>
  <div class="faq">
    <details><summary>What if we skip a month?</summary><p>Your link waits. Upload links don't expire, so last month's leftover drawings can still be sent later.</p></details>
    <details><summary>Can I give the Club as a gift?</summary><p>Yes. <a href="/gift">Gift the Club</a> for 3, 6 or 12 prepaid months. We email the upload links straight to them, and there's nothing to renew or cancel.</p></details>
    <details><summary>When am I charged?</summary><p>Today, then on the same day each month until you cancel.</p></details>
  </div>
</div></section>
"""
PAGES.append(page("/club", "WonderDraw Club", "Up to four drawings turned into art every month, each with a private proof first. $19/month, cancel anytime.", CLUB, active="/club"))

# ------------------------------------------------------------------ keepsakes
KEEP = f"""
<section class="section"><div class="narrow">
  <p class="crumbs"><a href="/">WonderDraw</a> / Keepsakes</p>
  <h1>Canvas &amp; mug keepsakes</h1>
  <p class="lead">Once you've approved your digital art, you can have it printed. Each keepsake is made to order from your finished piece.</p>
  <fieldset class="styles two" id="keep-pick"><legend>Tap the one you want</legend>
    <label class="style-opt"><input type="radio" name="item" value="canvas" checked><span><b class="opt-title">Canvas</b><b class="price">$39</b>A canvas print of your approved art.</span></label>
    <label class="style-opt"><input type="radio" name="item" value="mug"><span><b class="opt-title">11oz mug</b><b class="price">$24</b>Your child's art on a classic 11oz mug.</span></label>
    <label class="style-opt"><input type="radio" name="item" value="both"><span><b class="opt-title">Both</b><b class="price">$63</b>A canvas and a mug of the same art.</span></label>
  </fieldset>
  <p class="fine" style="margin-top:14px">Club members save 20%. Shipping is quoted before you pay.</p>
  <h2>How to order one</h2>
  <ol class="prose">
    <li>Approve your proof and get your final art.</li>
    <li>Send us a keepsake request with your order reference (it's in your emails).</li>
    <li>We confirm the price and shipping. Nothing is charged until you say yes.</li>
  </ol>
  <div class="cta-row"><a class="btn btn-primary" id="keep-go" href="/contact?topic=keepsake&amp;item=canvas">Request this keepsake</a></div>
  <div class="note blue" data-until="{XMAS_ENDS}">For Christmas, start your WonderDraw order by December 5 so there's time to print.</div>
  <p class="fine" style="margin-top:14px">Please don't send your street address until we ask for it.</p>
</div></section>
"""
PAGES.append(page("/keepsakes", "Keepsakes", "Turn your approved WonderDraw art into a canvas ($39) or an 11oz mug ($24). Made to order. Club members save 20%.", KEEP, active="/keepsakes"))

# ------------------------------------------------------------------ contact
CONTACT = f"""
<section class="section"><div class="narrow">
  <p class="crumbs"><a href="/">WonderDraw</a> / Contact</p>
  <h1>Talk to a person</h1>
  <p class="lead">Send us a note and a real person will reply by email. Or write to <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
  <form id="contact-form" class="stack card" method="post" action="/api/contact">
    <label>Your name<input type="text" name="name" autocomplete="name" required maxlength="80"></label>
    <label>Your email<input type="email" name="email" autocomplete="email" required maxlength="120"></label>
    <fieldset class="styles chips" id="topic-pick"><legend>What's it about? <span class="field-hint">Tap one.</span></legend>
      <label class="style-opt"><input type="radio" name="topic" value="new-order" required><span>A new order or which package to pick</span></label>
      <label class="style-opt"><input type="radio" name="topic" value="existing-order"><span>An order I already placed</span></label>
      <label class="style-opt"><input type="radio" name="topic" value="proof"><span>Feedback on my proof</span></label>
      <label class="style-opt"><input type="radio" name="topic" value="keepsake"><span>A canvas or mug keepsake</span></label>
      <label class="style-opt"><input type="radio" name="topic" value="club"><span>My Club membership</span></label>
      <label class="style-opt"><input type="radio" name="topic" value="privacy"><span>Privacy or deleting my files</span></label>
      <label class="style-opt"><input type="radio" name="topic" value="other"><span>Something else</span></label>
    </fieldset>
    <fieldset class="styles chips" id="item-pick" hidden><legend>Which keepsake?</legend>
      <label class="style-opt"><input type="radio" name="item" value="canvas"><span>Canvas <small>$39</small></span></label>
      <label class="style-opt"><input type="radio" name="item" value="mug"><span>11oz mug <small>$24</small></span></label>
      <label class="style-opt"><input type="radio" name="item" value="both"><span>Both <small>$63</small></span></label>
      <label class="style-opt"><input type="radio" name="item" value="unsure"><span>Not sure yet</span></label>
    </fieldset>
    <label>Order reference <span class="field-hint">Optional. It's in your WonderDraw emails.</span><input type="text" name="order" maxlength="40"></label>
    <label>Your message<textarea name="message" required maxlength="2000" rows="6"></textarea></label>
    <label class="hp" aria-hidden="true">Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
    <p class="fine">Please don't include card numbers or other sensitive details.</p>
    <button class="btn btn-primary" type="submit">Send message</button>
  </form>
  <h2>Quick answers</h2>
  <ul class="prose">
    <li><b>Upload page didn't open?</b> Reply to your Stripe receipt email with the photo and we'll take it from there.</li>
    <li><b>Cancel or update the Club?</b> Use <a href="{PORTAL}">Manage membership</a>.</li>
    <li><b>Lost your proof email?</b> Check spam for "WonderDraw", then send us a note with your email address.</li>
  </ul>
</div></section>
"""
PAGES.append(page("/contact", "Contact", "Questions about an order, a proof, a keepsake or the Club? Send WonderDraw a note and a real person replies.", CONTACT, active="/contact"))

# ------------------------------------------------------------------ guides
GUIDES = """
<section class="section"><div class="narrow">
  <p class="crumbs"><a href="/">WonderDraw</a> / Guides</p>
  <h1>Guides for parents</h1>
  <p class="lead">Short, useful, no fluff.</p>
  <div class="stack">
    <a class="card" href="/guides/photo-tips" style="text-decoration:none;color:inherit"><h3>How to photograph your child's drawing</h3><p>Seven quick steps for a sharp, true-color phone photo.</p></a>
    <a class="card" href="/guides/gift-ideas" style="text-decoration:none;color:inherit"><h3>Gifts made from your child's drawing</h3><p>What each option costs and when to order for Christmas.</p></a>
    <a class="card" href="/guides/art-night" style="text-decoration:none;color:inherit"><h3>A family art night that ends with a reveal</h3><p>An easy evening plan for kids 3 to 10, with drawing prompts.</p></a>
  </div>
</div></section>
"""
PAGES.append(page("/guides", "Guides for parents", "Tips for photographing kids' drawings, gift ideas and a family art night plan from WonderDraw.", GUIDES, active="/guides"))

PHOTO = """
<section class="section"><article class="narrow prose">
  <p class="crumbs"><a href="/">WonderDraw</a> / <a href="/guides">Guides</a> / Photo tips</p>
  <h1>How to photograph your child's drawing</h1>
  <p class="lead">A good photo is the difference between "close" and "that's exactly it." Here's how to get one in under a minute.</p>
  <ol>
    <li><b>Use daylight.</b> Stand near a window. Turn off the overhead light so it doesn't tint everything yellow.</li>
    <li><b>Lay it flat.</b> Put the drawing on a table or floor. Tape the corners if the paper curls.</li>
    <li><b>Shoot straight down.</b> Hold the phone parallel to the paper so the edges look like a rectangle, not a trapezoid.</li>
    <li><b>Watch your shadow.</b> If your head or phone casts a shadow, step to the side.</li>
    <li><b>Fill the frame.</b> Get close enough that the paper fills the photo, with a thin border around it.</li>
    <li><b>Tap to focus.</b> Tap the middle of the drawing on your screen before you take the shot.</li>
    <li><b>Skip filters.</b> We want the real crayon colors. JPG, PNG, WEBP or HEIC up to 15 MB all work.</li>
  </ol>
  <p>Ready? <a href="/#packages">Pick a package</a> and you'll upload right after checkout.</p>
</article></section>
"""
PAGES.append(page("/guides/photo-tips", "How to photograph your child's drawing", "Seven quick steps for a sharp, true-color phone photo of a child's drawing.", PHOTO, active="/guides"))

GIFT = f"""
<section class="section"><article class="narrow prose">
  <p class="crumbs"><a href="/">WonderDraw</a> / <a href="/guides">Guides</a> / Gift ideas</p>
  <h1>Gifts made from your child's drawing</h1>
  <p class="lead">The best gifts for grandparents are the ones they can't buy anywhere. Here's what you can make from one drawing, and what it costs.</p>
  <h2>For a small surprise: Spark Sketch, $24</h2>
  <p>Finished digital art you can print at home, set as a phone wallpaper or text to the family group chat.</p>
  <h2>For the big reaction: Magic Reveal, $49</h2>
  <p>Comes with a before-and-after reveal video. Play it at the dinner table. Bring tissues.</p>
  <h2>For the wall: add a canvas, $39</h2>
  <p>Once you approve the art, we can print it on canvas. A mug is $24 and lives on Grandpa's desk forever.</p>
  <h2>For the whole year: Gift the Club, from $57</h2>
  <p>Up to four new pieces every month. Pick 3, 6 or 12 prepaid months and we email the upload links straight to them. No card for them, nothing to cancel. A great "from all of us" gift. <a href="/gift">Gift the Club</a></p>
  <h2>Sending it to someone else</h2>
  <p>After checkout, the upload page has a <b>Send as a gift</b> box. Type their email and a note, and we'll send them the upload link. They snap the drawing and get the reveal.</p>
  <div class="note" data-until="{XMAS_ENDS}"><b>Christmas:</b> order by December 5 for digital art, and earlier if you want a canvas or mug in hand.</div>
  <div class="cta-row"><a class="btn btn-primary" href="/#packages">See packages</a></div>
</article></section>
"""
PAGES.append(page("/guides/gift-ideas", "Gifts made from your child's drawing", "Gift ideas from a child's drawing: digital art, reveal videos, canvases, mugs and a monthly club. Prices and Christmas order dates.", GIFT, active="/guides"))

ART = """
<section class="section"><article class="narrow prose">
  <p class="crumbs"><a href="/">WonderDraw</a> / <a href="/guides">Guides</a> / Family art night</p>
  <h1>A family art night that ends with a reveal</h1>
  <p class="lead">About an hour, works for ages 3 to 10, and costs a pack of crayons.</p>
  <h2>Set up (5 minutes)</h2>
  <ul><li>Plain white paper, the thicker the better.</li><li>Crayons or markers with strong colors. Pencil is hard to see in a photo.</li><li>A table near a window if it's still light out.</li></ul>
  <h2>Pick a prompt</h2>
  <ul>
    <li>Draw a pet you wish you had.</li><li>Draw our house if it could fly.</li><li>Draw your best friend as a superhero.</li>
    <li>Draw what you'll be when you grow up.</li><li>Draw a monster who's scared of something silly.</li>
  </ul>
  <h2>Ask for the story</h2>
  <p>When they're done, ask "who is this, and what are they doing?" Write down their exact words. That story goes in your WonderDraw order and shapes the art.</p>
  <h2>Pick one and photograph it</h2>
  <p>Let them choose their favorite. Use our <a href="/guides/photo-tips">photo tips</a>, then send it in. In a few days you'll have a reveal to watch together.</p>
</article></section>
"""
PAGES.append(page("/guides/art-night", "A family art night that ends with a reveal", "An easy one-hour family art night plan for kids 3 to 10, with drawing prompts and tips.", ART, active="/guides"))

# ------------------------------------------------------------------ privacy
PRIV = f"""
<section class="section"><article class="narrow prose">
  <p class="crumbs"><a href="/">WonderDraw</a> / Privacy</p>
  <h1>Privacy &amp; guardian consent</h1>
  <p class="fine">Last updated November 19, 2026</p>
  <p class="lead">Plain version: we use your child's drawing to make your art, we keep it private, and you can ask us to delete it any time.</p>
  <h2>Who we are</h2>
  <p>WonderDraw is run by Luckey Bear Creations LLC in Minot, North Dakota. Contact: <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
  <h2>Parent or guardian only</h2>
  <p>Orders must be placed by an adult (18+). When you upload a drawing you confirm you're the child's parent or legal guardian, or that you have their permission. We don't collect information directly from children.</p>
  <h2>What we collect</h2>
  <ul>
    <li>Your name and email (from checkout) so we can send proofs and files.</li>
    <li>The photo of the drawing, the style you pick, and the story you write.</li>
    <li>The art we make and any change requests.</li>
  </ul>
  <p>A first name, nickname or no name for your child is fine. Please don't put full names, schools or addresses in the story.</p>
  <h2>Who helps us</h2>
  <ul>
    <li><b>Stripe</b> handles payments. We never see your full card number.</li>
    <li><b>Replicate</b> runs the AI image model that turns the drawing into art. The drawing is sent there only to make your picture.</li>
    <li><b>Cloudflare</b> hosts this site and stores your files.</li>
    <li><b>Resend</b> sends our emails.</li>
  </ul>
  <p>We don't sell your information, and we don't use your child's drawing to train AI.</p>
  <h2>Sharing</h2>
  <p>We never post a child's drawing, art, story or reaction anywhere unless a parent gives separate permission for that specific piece.</p>
  <h2>How long we keep files</h2>
  <p>We keep drawings and finished art so you can re-download them or order keepsakes later. Ask any time and we'll delete them.</p>
  <h2>Deleting your files</h2>
  <p><a href="/contact?topic=privacy">Send a privacy request</a> with the email you ordered with. We'll confirm when it's done.</p>
</article></section>
"""
PAGES.append(page("/privacy-consent", "Privacy & guardian consent", "How WonderDraw keeps your child's drawing private: who sees it, which vendors help, how long files are kept, and how to delete them.", PRIV))

# ------------------------------------------------------------------ terms
TERMS = f"""
<section class="section"><article class="narrow prose">
  <p class="crumbs"><a href="/">WonderDraw</a> / Terms</p>
  <h1>Terms &amp; order expectations</h1>
  <p class="fine">Last updated November 19, 2026. WonderDraw is a service of Luckey Bear Creations LLC.</p>
  <h2>How an order works</h2>
  <p>After checkout, a parent or guardian uploads the drawing and its story. We make the art with AI tools and a person reviews it. You get a private, watermarked proof within 5 business days of sending the drawing. Final files are released when you approve the proof.</p>
  <h2>Changes</h2>
  <p>Magic Reveal includes 1 round of changes. The Big Imagination Bundle includes up to 2. Club members get 1 on each drawing. Spark Sketch doesn't include changes, but if we got something clearly wrong we'll fix it.</p>
  <h2>Refunds</h2>
  <p>If we haven't started on your art, ask and we'll refund you in full. Once a proof is delivered we'll work through your included changes with you. If we can't make something you're happy with, talk to us. We'd rather refund than keep money for art you don't love.</p>
  <h2>WonderDraw Club</h2>
  <ul>
    <li>$19 a month, renewing on the same day each month until you cancel.</li>
    <li>Each paid month includes up to four drawings turned into art, each with a proof and 1 round of changes. Unused drawings stay on that month's link, which doesn't expire.</li>
    <li>Cancel any time at <a href="{PORTAL}">Manage membership</a> (enter your email to get a sign-in link). You keep the month you've paid for.</li>
    <li>Members get a 20% code for keepsakes and the one-time packages. It's sent in the welcome email.</li>
    <li>CLUB6 offer: memberships started by December 31, 2026 with code CLUB6 pay $6 for the first month, then $19.</li>
  </ul>
  <h2>Club gifts</h2>
  <ul>
    <li>A Club gift is a one-time payment for 3, 6 or 12 months. It doesn't renew and nobody is charged again.</li>
    <li>We email the recipient one upload link a month, good for up to four drawings, starting on the date the buyer picks. Unused links don't expire.</li>
    <li>Recipients get the same proofs, 1 round of changes on each drawing and 20% member code as Club members.</li>
    <li>If a month hasn't been sent yet, the buyer can ask us to refund it.</li>
  </ul>
  <h2>Keepsakes</h2>
  <p>Canvas and mug keepsakes are requested after you approve your art. We confirm price and shipping before charging anything.</p>
  <h2>Using the art</h2>
  <p>The finished art is for your family's personal use: print it, frame it, share it with family. Ask us first before any business or commercial use.</p>
  <h2>Contact</h2>
  <p><a href="/contact">Contact page</a> or <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
</article></section>
"""
PAGES.append(page("/terms", "Terms & order expectations", "WonderDraw order terms: proofs, changes, refunds, Club membership and cancellation, keepsakes and usage.", TERMS))

# ------------------------------------------------------------------ free printable (Fridge Gallery Kit)
KIT_CONSENT = "I'm 18 or older. Email me the kit plus WonderDraw tips and offers from Luckey Bear Creations. Unsubscribe anytime."
KIT = f"""
<section class="section"><div class="narrow">
  <p class="crumbs"><a href="/">WonderDraw</a> / Free printable</p>
  <p class="hand">Free printable</p>
  <h1>Give the fridge drawings a proper gallery</h1>
  <p class="lead">Your kid hands you a drawing and it goes straight on the fridge. The Fridge Gallery Kit turns that moment into an opening night.</p>
  <ul class="prose">
    <li><b>Frame-style borders.</b> Print, trim and tape a drawing inside. Some look like a gold museum frame, some like a plain gallery mat.</li>
    <li><b>A Meet the Artist card.</b> A little card for the wall beside the art. Fill it in together: the title, what it shows, the favorite color.</li>
    <li><b>Ten drawing prompts.</b> Short ideas for the afternoons when they say there is nothing to draw.</li>
  </ul>
  <div id="kit-form-wrap">
    <form id="kit-form" class="stack card" novalidate>
      <h2 style="font-size:1.6rem;margin:0">Get it free by email</h2>
      <p class="fine" style="margin:0">One printable PDF, sent right away.</p>
      <label>Your email<input id="kit-email" type="email" name="email" autocomplete="email" inputmode="email" required maxlength="120"></label>
      <label>First name <span class="field-hint">Optional</span><input type="text" name="first_name" autocomplete="given-name" maxlength="60"></label>
      <label class="check"><input type="checkbox" name="consent" value="yes"> <span>{KIT_CONSENT}</span></label>
      <input type="hidden" name="brand" value="wonderdraw">
      <input type="hidden" name="lead_magnet" value="fridge-gallery-kit">
      <p id="kit-error" class="error" role="alert"></p>
      <button class="btn btn-primary" type="submit">Send me the kit</button>
      <p class="fine">For parents and adults 18+. We never collect children's emails. See how we handle your email: <a href="/privacy-consent">privacy</a>.</p>
    </form>
  </div>
  <div id="kit-thanks" class="card soft" tabindex="-1" aria-live="polite" hidden>
    <h2 style="font-size:1.6rem">The kit is on its way</h2>
    <p id="kit-thanks-text">Check your inbox for the Fridge Gallery Kit. If it isn't there in a few minutes, look in Promotions or Spam and move it to your inbox so the next note finds you.</p>
    <div class="cta-row"><a class="btn" href="/#packages">See WonderDraw packages</a></div>
  </div>
  <h2>Who's behind this</h2>
  <p>WonderDraw is run by Gus at Luckey Bear Creations in Minot, North Dakota. We turn a child's drawing into finished, frame-worthy art with AI image tools, and a real person checks every piece. You get a private proof within 5 business days, and a child's art is never posted anywhere unless a parent says yes. Packages start at $24.</p>
</div></section>
<script>
(function () {{
  var ENDPOINT = "https://lbc-funnels-signup.luckeybearcreations.workers.dev/";
  var PDF = "/downloads/fridge-gallery-kit.pdf";
  var q = new URLSearchParams(location.search);
  var form = document.getElementById("kit-form"), err = document.getElementById("kit-error");
  var btn = form.querySelector("button"), label = btn.textContent;
  form.addEventListener("submit", function (ev) {{
    ev.preventDefault(); err.textContent = "";
    if (!form.email.value || !form.email.checkValidity()) {{ err.textContent = "Please enter a valid email address."; form.email.focus(); return; }}
    if (!form.consent.checked) {{ err.textContent = "Please tick the box so we can email you the printable."; form.consent.focus(); return; }}
    var data = {{}};
    new FormData(form).forEach(function (v, k) {{ data[k] = typeof v === "string" ? v.trim() : v; }});
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) {{ data[k] = (q.get(k) || "").slice(0, 100); }});
    data.consent = true; data.consent_text = {json.dumps(KIT_CONSENT)};
    data.page = location.origin + location.pathname; data.submitted_at = new Date().toISOString();
    btn.disabled = true; btn.textContent = "Sending...";
    fetch(ENDPOINT, {{ method: "POST", headers: {{ "Content-Type": "application/json" }}, body: JSON.stringify(data) }})
      .then(function (r) {{ if (!r.ok) throw new Error("status " + r.status); return r.json(); }})
      .then(function (res) {{
        if (res && res.paused) {{
          document.getElementById("kit-thanks-text").innerHTML = 'Emails are paused right now, so here is the kit directly: <a href="' + PDF + '">download the Fridge Gallery Kit (PDF)</a>.';
        }}
        document.getElementById("kit-form-wrap").hidden = true;
        var t = document.getElementById("kit-thanks"); t.hidden = false; t.focus();
      }})
      .catch(function () {{
        err.textContent = "Sorry, that didn't go through. Please check your connection and try again in a minute.";
        btn.disabled = false; btn.textContent = label;
      }});
  }});
}})();
</script>
"""
PAGES.append(page("/fridge-gallery-kit", "Free Fridge Gallery Kit", "A free printable for parents: frame-style borders, a Meet the Artist card and ten drawing prompts for your kid's fridge gallery.", KIT))

# ------------------------------------------------------------------ thanks / upload
THANKS = """
<section class="section"><div class="narrow">
  <div id="checking"><h1>One second…</h1><p class="lead">Finding your order.</p></div>

  <div id="missing" hidden>
    <h1>We couldn't find your order on this page</h1>
    <p class="lead">No problem, your payment is safe. Reply to your Stripe receipt email with a photo of the drawing and we'll take it from there.</p>
    <p>Or <a href="/contact?topic=existing-order">send us a note</a> and a real person will sort it out.</p>
  </div>

  <div id="upload" hidden>
    <p class="hand">Thank you!</p>
    <h1>Now send us the drawing</h1>
    <p class="lead">Your <b data-package>order</b> is paid. This takes about two minutes. <span id="month-line" hidden>This is for your <b id="month-name"></b> Club month.</span></p>
    <p id="left-line" class="fine" hidden></p>
    <form id="upload-form" class="stack" novalidate>
      <label id="dropzone" class="dropzone" for="photo">
        <img id="preview" alt="Preview of your photo" hidden>
        <b id="drop-label">Tap to choose a photo, or drop it here</b>
        <span class="field-hint">Flat, in daylight, filling the frame. JPG, PNG, WEBP or HEIC. <a href="/guides/photo-tips" target="_blank" rel="noopener">Photo tips</a></span>
        <input id="photo" name="photo" type="file" accept="image/*,.heic,.heif">
      </label>
      <fieldset class="styles"><legend>Pick a style</legend>
        <label class="style-opt"><input type="radio" name="style" value="storybook" checked><span><i class="sw-storybook"></i>Storybook</span></label>
        <label class="style-opt"><input type="radio" name="style" value="watercolor"><span><i class="sw-watercolor"></i>Watercolor</span></label>
        <label class="style-opt"><input type="radio" name="style" value="cartoon3d"><span><i class="sw-cartoon3d"></i>3D cartoon</span></label>
        <label class="style-opt"><input type="radio" name="style" value="papercut"><span><i class="sw-papercut"></i>Paper cut-out</span></label>
      </fieldset>
      <label>What's in the drawing? <span class="field-hint">In your kid's words if you can. "That's Biscuit, he's chasing his red ball."</span><textarea name="story" maxlength="600" rows="4"></textarea></label>
      <label id="scene-field" hidden>Describe the background scene <span class="field-hint">Bundle only. "A sunny park with a big oak tree."</span><textarea name="scene" maxlength="300" rows="3"></textarea></label>
      <label class="check"><input type="checkbox" name="consent" value="yes"> <span>I'm this child's parent or guardian (or have their permission), and I agree to the <a href="/privacy-consent" target="_blank" rel="noopener">privacy terms</a>.</span></label>
      <div id="bar" class="progress" hidden><i id="bar-fill"></i></div>
      <p id="upload-error" class="error" role="alert"></p>
      <button class="btn btn-primary" type="submit">Send the drawing</button>
    </form>

    <div id="gift-box" class="card soft" style="margin-top:36px" hidden>
      <h3>Is this a gift? Send the upload link to them</h3>
      <p class="form-note">If someone else has the drawing, we'll email them this upload page and they'll get the proof.</p>
      <form id="gift-form" class="stack">
        <label>Their email<input type="email" name="to" required maxlength="120"></label>
        <label>Your name<input type="text" name="from" required maxlength="60"></label>
        <label>A short note <span class="field-hint">Optional</span><textarea name="note" maxlength="300" rows="3"></textarea></label>
        <p id="gift-msg" class="error" role="alert"></p>
        <button class="btn" type="submit">Send the gift link</button>
      </form>
    </div>
  </div>

  <div id="done" hidden>
    <p class="hand">Got it!</p>
    <h1>We have the drawing</h1>
    <p class="lead">Your <b data-package>order</b> is in. You'll get an email with a private proof within 5 business days.</p>
    <p id="more-line" class="fine" hidden></p>
    <div class="note green">Add <b>hello@shopluckybears.com</b> to your contacts so the proof doesn't land in spam.</div>
    <div class="cta-row"><button id="another" class="btn btn-primary" type="button" hidden>Send another drawing</button></div>
    <div class="cta-row"><a class="btn" href="/keepsakes">See keepsakes</a><a class="btn btn-ghost" href="/">Back to WonderDraw</a></div>
  </div>

  <div id="sent" hidden>
    <h1>Gift link sent</h1>
    <p class="lead">We emailed the upload link to <b id="sent-to"></b>. Once they send the drawing, the proof goes to them.</p>
  </div>
</div></section>
<script src="/upload.js" defer></script>
"""
page("/thanks", "Send your drawing", "Upload your child's drawing for your WonderDraw order.", THANKS, noindex=True, show_notice=False)

# ------------------------------------------------------------------ event band / card landing
FAIR = f"""
<section class="section"><div class="narrow">
  <p class="hand">Hi from Luckey Bear Creations</p>
  <h1>Tapped one of our bands or cards?</h1>
  <p class="lead">Thanks for saying hi. Lucky Bear tap bands and cards are made by the same small team that runs WonderDraw, where we turn kids' drawings into finished art.</p>
  <div class="card">
    <h2 style="font-size:1.6rem">A thank-you for tapping</h2>
    <p>Try WonderDraw Club for <b>$6</b> your first month (normally $19). Up to four drawings a month turned into art, private proof first, cancel anytime.</p>
    <div class="cta-row"><a class="btn btn-primary" href="/go/club?code=FAIR6">Claim the $6 month</a><a class="btn btn-ghost" href="/#packages">See all packages</a></div>
    <p class="fine">Code FAIR6 is applied for you. New members only.</p>
  </div>
  <h2>Want tap bands for your own event?</h2>
  <p>See what Lucky Bear Tap can do at <a href="https://luckybeartap.com">luckybeartap.com</a>.</p>
</div></section>
"""
page("/fair", "Thanks for tapping", "A thank-you from Luckey Bear Creations: your first month of WonderDraw Club for $6.", FAIR, noindex=True)

# ------------------------------------------------------------------ 404
NF = """
<section class="section"><div class="narrow">
  <p class="hand">Hmm.</p>
  <h1>That page wandered off the paper</h1>
  <p class="lead">The link might be old, or a letter got smudged.</p>
  <div class="cta-row"><a class="btn btn-primary" href="/">Go to WonderDraw</a><a class="btn" href="/contact">Contact us</a></div>
</div></section>
"""
page("/404", "Page not found", "This page doesn't exist.", NF, noindex=True)

# ------------------------------------------------------------------ sitemap + robots
urls = "".join(f"<url><loc>{SITE}{p}</loc><lastmod>2026-11-20</lastmod></url>" for p in PAGES)
(ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n')
(ROOT / "robots.txt").write_text(f"User-agent: *\nDisallow: /admin/\nDisallow: /api/\nDisallow: /proof/\nDisallow: /final/\nDisallow: /media/\nDisallow: /thanks\n\nSitemap: {SITE}/sitemap.xml\n")
print("built", len(PAGES), "public pages")
