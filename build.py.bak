#!/usr/bin/env python3
"""
Southend Club Finder - static site generator.

clubs.json is the single source of truth. Run this after editing it:

    python3 build.py

It regenerates:
  - index.html      (head metadata, JSON-LD, the club data used by the app,
                     and a crawlable static listing - all between BUILD markers)
  - clubs/<slug>/index.html   one static page per category
  - sitemap.xml
  - robots.txt

Everything between "<!-- BUILD:x -->" and "<!-- /BUILD:x -->" markers is
machine-generated. Edit clubs.json or this script, not the generated blocks.
"""

import json
import html
import os
import re
import shutil
from datetime import date

SITE = "https://southend-club-finder.netlify.app"
SITE_NAME = "Southend Club Finder"
TODAY = date.today().isoformat()
ROOT = os.path.dirname(os.path.abspath(__file__))

# --------------------------------------------------------------------------
# Categories: slug, page title, meta description, and an intro paragraph.
# The intro text is what gives each page something to rank with beyond the
# listings themselves - edit these freely, they are hand-written.
# --------------------------------------------------------------------------

CATEGORIES = [
    {
        "cat": "Kids & Family",
        "slug": "kids-and-family",
        "h1": "Kids’ and family clubs in Southend-on-Sea",
        "title": "Kids’ & Family Clubs in Southend-on-Sea | Free & Low-Cost Groups",
        "desc": "Family clubs, stay-and-play sessions and children’s groups across "
                "Southend-on-Sea, Leigh, Westcliff and Shoeburyness. Mostly free or "
                "donation-based, updated regularly.",
        "intro": "Stay-and-play sessions and children’s groups where you stay with your child rather than dropping them off – so they work for meeting other parents too. Most are free or ask only a small donation, and several run right through the school holidays.",
    },
    {
        "cat": "Social & Friendship",
        "slug": "social-and-friendship",
        "h1": "Social clubs and friendship groups in Southend-on-Sea",
        "title": "Social Clubs & Friendship Groups in Southend-on-Sea | Meet People Locally",
        "desc": "Social clubs, meet-up groups and friendship circles for adults in "
                "Southend-on-Sea - for new arrivals, over-60s, women’s groups, choirs "
                "and community clubs.",
        "intro": "Making friends as an adult is awkward, and these groups exist because other people found it hard too. Some are long-standing members’ clubs with a bar and a quiz night; others are informal meet-ups where a dozen people get a coffee and see who turns up.",
    },
    {
        "cat": "Sport & Active",
        "slug": "sport-and-active",
        "h1": "Sports clubs and active groups in Southend-on-Sea",
        "title": "Sports Clubs & Walking Groups in Southend-on-Sea | Running, Cycling, Bowls",
        "desc": "Running, walking, cycling, rugby, football, athletics and bowls clubs "
                "in Southend-on-Sea. Free parkruns and rambling groups through to "
                "established local clubs.",
        "intro": "You don’t need to be sporty to use this list – it runs from free weekly walks and a Saturday parkrun where walking the whole thing is entirely normal, up to clubs that have been racing since the 1920s. Most will let you try a session before you commit to anything.",
    },
    {
        "cat": "Support groups",
        "slug": "support-groups",
        "h1": "Support groups in Southend-on-Sea",
        "title": "Support Groups in Southend-on-Sea | Parents, Neurodiversity, Wellbeing",
        "desc": "Free and charity-run support groups in Southend-on-Sea for parents, "
                "neurodiverse people and families, and anyone who finds busy spaces "
                "difficult.",
        "intro": "Gentler spaces, run mostly by charities and volunteers – for parents in the early months, for neurodiverse people and their families, and for anyone who finds busy rooms difficult. If you’re in crisis rather than looking for a group, please contact your GP or NHS 111.",
    },
    {
        "cat": "Days out / Free things",
        "slug": "days-out-and-free-things",
        "h1": "Free days out and things to do in Southend-on-Sea",
        "title": "Free Things to Do in Southend-on-Sea | Days Out & Community Events",
        "desc": "Free events, community days out and local what’s-on guides for "
                "Southend-on-Sea - useful for school holidays and rainy weekends.",
        "intro": "Community event organisers and local what’s-on guides rather than one-off listings, so this stays useful all year instead of going stale by next month. Between them they cover holiday clubs, seasonal events and small neighbourhood things.",
    },
]

CAT_BY_NAME = {c["cat"]: c for c in CATEGORIES}

# JSON-LD type per category - helps search engines understand what each listing is
SCHEMA_TYPE = {
    "Sport & Active": "SportsActivityLocation",
    "Kids & Family": "Organization",
    "Social & Friendship": "Organization",
    "Support groups": "Organization",
    "Days out / Free things": "Organization",
}

THEME_CSS = """  :root {
    --font-heading: "Bricolage Grotesque", system-ui, sans-serif;
    --font-heading-weight: 600;
    --color-accent: #2b7897;
    --color-accent-100: #e9f3f8;
    --color-accent-200: #c9e3ee;
    --color-accent-300: #9ecfe1;
    --color-accent-400: #63aecb;
    --color-accent-500: #3d8fb0;
    --color-accent-600: #226a89;
    --color-accent-700: #1a5570;
    --color-accent-800: #143f53;
    --color-accent-900: #0e2c3a;
  }
  html, body { margin: 0; background: var(--color-bg); }
  a { color: var(--color-accent); }
  a:hover { color: var(--color-accent-700); }"""

ARROW_SVG = ('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
             'stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
             '<path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg>')

PIN_SVG = ('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
           'stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
           '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path>'
           '<circle cx="12" cy="10" r="3"></circle></svg>')


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------

def e(s):
    return html.escape(str(s or ""), quote=True)


def long_date(d=None):
    """'7 August 2025' - strftime('%-d') is glibc-only, so build the day by hand."""
    d = d or date.today()
    return f"{d.day} {d.strftime('%B %Y')}"


def club_url(c):
    if c.get("link"):
        return c["link"]
    from urllib.parse import quote
    return "https://www.facebook.com/search/top?q=" + quote(c.get("search", c["name"]))


def join_label(c):
    return "Visit website" if c.get("link") else "Find on Facebook"


def age_label(ages):
    f = [a for a in ages if a != "18-35"]
    if len(f) >= 3:
        return "All ages"
    m = {"0-18": "Under 18s", "35-60": "35–60", "60+": "60+"}
    return ", ".join(m[x] for x in f if x in m)


def cost_tag_class(cost):
    if cost == "Free":
        return "tag tag-accent-2"
    if cost == "Donation":
        return "tag tag-neutral"
    return "tag tag-accent"


def sort_clubs(clubs):
    rank = {"Free": 0, "Donation": 1, "Paid": 2}
    return sorted(enumerate(clubs), key=lambda p: (rank.get(p[1].get("cost"), 3), p[0]))


def render_card(c):
    """Static HTML card matching the app's card markup."""
    tags = ['<span class="tag tag-outline">%s</span>' % e(c["cat"])]
    if c.get("cost"):
        tags.append('<span class="%s">%s</span>' % (cost_tag_class(c["cost"]), e(c["cost"])))
    if c.get("charity"):
        tags.append('<span class="tag tag-neutral">Charity-run</span>')
    return f'''        <div class="card elev-sm" style="gap:var(--space-3)">
          <div style="display:flex;flex-wrap:wrap;gap:6px">{''.join(tags)}</div>
          <h3 class="card-title" style="font-size:20px">{e(c["name"])}</h3>
          <p class="card-body" style="font-size:14px;line-height:1.5">{e(c["desc"])}</p>
          <div class="card-meta" style="flex-wrap:wrap;gap:4px 14px">
            <span style="display:inline-flex;align-items:center;gap:5px">{PIN_SVG}{e(c["area"])}</span>
            <span>{e(age_label(c["ages"]))}</span>
            <span>{e(c["day"])}</span>
          </div>
          <a class="btn btn-secondary" href="{e(club_url(c))}" target="_blank" rel="noopener" style="align-self:flex-start;margin-top:auto;background:var(--color-accent-100);color:var(--color-accent-800);border-color:var(--color-accent-200)">{join_label(c)} {ARROW_SVG}</a>
        </div>'''


def ld_item_list(clubs, list_name, list_url):
    items = []
    for i, c in enumerate(clubs, start=1):
        items.append({
            "@type": "ListItem",
            "position": i,
            "item": {
                "@type": SCHEMA_TYPE.get(c["cat"], "Organization"),
                "name": c["name"],
                "description": c["desc"],
                "url": club_url(c),
                "areaServed": {"@type": "Place", "name": c["area"] + ", Southend-on-Sea, Essex, UK"},
                "address": {
                    "@type": "PostalAddress",
                    "addressLocality": c["area"],
                    "addressRegion": "Essex",
                    "addressCountry": "GB",
                },
            },
        })
    return {
        "@type": "ItemList",
        "name": list_name,
        "url": list_url,
        "numberOfItems": len(clubs),
        "itemListElement": items,
    }


def ld_block(obj):
    return ('<script type="application/ld+json">\n'
            + json.dumps(obj, ensure_ascii=False, indent=2)
            + '\n</script>')


def head_meta(title, desc, url, og_type="website"):
    return f'''<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:locale" content="en_GB">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Southend Club Finder - social clubs and community groups in Southend-on-Sea">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{SITE}/og-image.png">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta name="geo.region" content="GB-SOS">
<meta name="geo.placename" content="Southend-on-Sea">'''


def category_nav(current_slug=None, depth=0, compact=False):
    """Row of links to every category page. depth = folder depth from site root.

    compact=True renders it as quiet inline links rather than pills - used on the
    homepage, where the filter chips above are the primary way to browse."""
    up = "../" * depth
    if compact:
        links = " &middot; ".join(
            f'<a href="{up}clubs/{c["slug"]}/" style="font-size:13px">{e(c["cat"])}</a>'
            for c in CATEGORIES
        )
        return f'<div style="display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center">{links}</div>'
    out = []
    for c in CATEGORIES:
        href = f"{up}clubs/{c['slug']}/"
        if c["slug"] == current_slug:
            out.append(f'<span class="tag tag-accent" style="padding:7px 14px;border-radius:999px;font-size:13px">{e(c["cat"])}</span>')
        else:
            out.append(f'<a href="{href}" class="tag tag-outline" style="padding:7px 14px;border-radius:999px;font-size:13px;text-decoration:none">{e(c["cat"])}</a>')
    return ('<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">'
            + "".join(out) + "</div>")


# --------------------------------------------------------------------------
# Category pages
# --------------------------------------------------------------------------

CATEGORY_TEMPLATE = '''<!DOCTYPE html>
<html lang="en-GB">
<head>
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-MBR6SE31K8"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('js', new Date());
  gtag('config', 'G-MBR6SE31K8');
</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<link rel="icon" href="../../favicon.svg" type="image/svg+xml">
{meta}
<link rel="stylesheet" href="../../_ds/organic-c8255c1a-c4de-495b-9750-fe9e50ab7a2f/styles.css">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700;12..96,800&display=swap" rel="stylesheet">
<style>
{theme}
</style>
{ld}
</head>
<body>
<div style="min-height:100%;background:var(--color-bg);padding-bottom:var(--space-8)">

  <nav class="nav" style="position:relative;z-index:2;max-width:1160px;margin:0 auto;width:100%">
    <a class="nav-brand" href="../../" style="font-weight:400;text-decoration:none"><span style="color:var(--color-accent);font-weight:700">Southend</span> Club &amp; Group Finder</a>
    <a href="../../">Browse all</a>
    <a class="btn btn-primary" href="{form}" target="_blank" rel="noopener" style="color:var(--color-bg);padding:9px 18px">Add / correct a club</a>
  </nav>

  <header style="max-width:1160px;margin:0 auto;padding:var(--space-6) var(--space-4) var(--space-4)">
    <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:var(--space-3)">
      <a href="../../">Home</a> <span class="text-muted">/</span> <span class="text-muted">{cat}</span>
    </nav>
    <h1 style="font-size:44px;margin:0 0 var(--space-3);line-height:1.08;max-width:760px">{h1}</h1>
    <p style="font-size:17px;max-width:660px;line-height:1.6">{intro}</p>
    <p style="font-size:14px" class="text-muted"><strong>{count}</strong> {noun} listed &middot; last updated {updated}</p>
  </header>

  <section style="max-width:1160px;margin:0 auto var(--space-6);padding:0 var(--space-4)">
    <span style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--color-neutral-700);display:block;margin-bottom:8px">Other categories</span>
    {nav}
  </section>

  <main style="max-width:1160px;margin:0 auto;padding:0 var(--space-4)">
    <h2 class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">{cat} listings</h2>
    <div style="display:grid;gap:var(--space-3);grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">
{cards}
    </div>
  </main>

  <section style="max-width:1160px;margin:var(--space-8) auto 0;padding:0 var(--space-4)">
    <div style="position:relative;background:var(--color-accent-2-100);border-radius:calc(var(--radius-lg) * 1.15);padding:var(--space-8) var(--space-6);overflow:hidden">
      <div style="position:relative;max-width:560px">
        <span class="tag tag-accent-2">Help it grow</span>
        <h2 style="font-size:32px;margin:var(--space-2) 0 var(--space-3)">Know a {lower} group we've missed &ndash; or spotted something wrong?</h2>
        <p style="font-size:17px;max-width:480px">This directory grows from the people who use it. If there's a friendly local group that helped you feel at home, add it so the next new family finds it too.</p>
        <a class="btn btn-primary" href="{form}" target="_blank" rel="noopener" style="margin-top:var(--space-2)">Add / correct a club {arrow}</a>
      </div>
    </div>
  </section>

  <footer style="max-width:1160px;margin:var(--space-8) auto 0;padding:var(--space-6) var(--space-4) 0;border-top:1px solid var(--color-divider)">
    <div style="display:flex;flex-wrap:wrap;gap:var(--space-6);justify-content:space-between;padding-top:var(--space-4)">
      <div style="max-width:500px">
        <h2 style="font-size:18px;margin-bottom:var(--space-2)">Why this exists</h2>
        <p class="text-muted" style="font-size:14px">This is a small, community-run directory &ndash; not a business, and nothing is sold here. It started when a family new to Southend asked where to find their people, and neighbours answered with dozens of warm suggestions. If a club here helped you feel at home, pass it on.</p>
      </div>
      <div>
        <h2 style="font-size:18px;margin-bottom:var(--space-2)">Get in touch</h2>
        <p class="text-muted" style="font-size:14px">Corrections, additions or hellos welcome &ndash; get in touch <a href="mailto:j03qvj2nr@mozmail.com">here</a>.</p>
      </div>
    </div>
    <p class="text-muted" style="font-size:12px;padding:var(--space-4) 0">Listings are extracted from Facebook, the internet or from submissions. Please check current details with each group before you go.<br />Set up by James.</p>
  </footer>

</div>
</body>
</html>
'''

FORM_URL = ("https://docs.google.com/forms/d/e/1FAIpQLSdw6dbnOPkQU525b0FPLennjor"
            "I6yctRwg28qBhkhJ0S43EKQ/viewform?usp=publish-editor")


def build_category_pages(clubs):
    for cfg in CATEGORIES:
        members = [c for _, c in sort_clubs([c for c in clubs if c["cat"] == cfg["cat"]])]
        url = f"{SITE}/clubs/{cfg['slug']}/"
        ld = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "CollectionPage",
                    "@id": url,
                    "url": url,
                    "name": cfg["title"],
                    "description": cfg["desc"],
                    "inLanguage": "en-GB",
                    "isPartOf": {"@type": "WebSite", "@id": SITE + "/#website"},
                    "dateModified": TODAY,
                },
                {
                    "@type": "BreadcrumbList",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
                        {"@type": "ListItem", "position": 2, "name": cfg["cat"], "item": url},
                    ],
                },
                ld_item_list(members, cfg["h1"], url),
            ],
        }
        page = CATEGORY_TEMPLATE.format(
            title=e(cfg["title"]),
            desc=e(cfg["desc"]),
            url=url,
            meta=head_meta(cfg["title"], cfg["desc"], url),
            theme=THEME_CSS,
            ld=ld_block(ld),
            cat=e(cfg["cat"]),
            h1=e(cfg["h1"]),
            intro=e(cfg["intro"]),
            count=len(members),
            noun="club" if len(members) == 1 else "clubs and groups",
            updated=long_date(),
            nav=category_nav(cfg["slug"], depth=2),
            cards="\n".join(render_card(c) for c in members),
            lower=cfg["cat"].split(" ")[0].lower(),
            form=FORM_URL,
            arrow=ARROW_SVG,
        )
        outdir = os.path.join(ROOT, "clubs", cfg["slug"])
        os.makedirs(outdir, exist_ok=True)
        with open(os.path.join(outdir, "index.html"), "w", encoding="utf-8") as f:
            f.write(page)
        print(f"  clubs/{cfg['slug']}/index.html  ({len(members)} clubs)")


# --------------------------------------------------------------------------
# Homepage injection
# --------------------------------------------------------------------------

def static_listing(clubs):
    """A crawlable, no-JS listing of every club. Also acts as the fallback if
    the interactive grid fails to load."""
    rows = []
    for c in sorted(clubs, key=lambda x: x["name"].lower()):
        bits = [e(c["cat"]), e(c["area"]), e(age_label(c["ages"]))]
        if c.get("cost"):
            bits.append(e(c["cost"]))
        bits.append(e(c["day"]))
        rows.append(
            f'      <li style="margin-bottom:var(--space-3)">'
            f'<a href="{e(club_url(c))}" target="_blank" rel="noopener"><strong>{e(c["name"])}</strong></a> '
            f'<span class="text-muted" style="font-size:13px">&ndash; {" &middot; ".join(bits)}</span><br>'
            f'<span style="font-size:14px">{e(c["desc"])}</span></li>'
        )
    cat_links = " &middot; ".join(
        f'<a href="clubs/{c["slug"]}/">{e(c["cat"])}</a>' for c in CATEGORIES
    )
    return f'''  <section id="all-clubs" style="max-width:1160px;margin:var(--space-8) auto 0;padding:0 var(--space-4)">
    <h2 style="font-size:28px;margin:0 0 var(--space-2)">Every club I found, A&ndash;Z</h2>
    <p class="text-muted" style="font-size:14px;max-width:660px">The full list, in case the filters above aren't what you need. Browse by category: {cat_links}.</p>
    <ul style="list-style:none;padding:0;margin:var(--space-4) 0 0;columns:2;column-gap:var(--space-6);max-width:100%">
{chr(10).join(rows)}
    </ul>
    <p class="text-muted" style="font-size:13px;margin-top:var(--space-4)">Last updated {long_date()}.</p>
  </section>'''


def inject(src, name, content):
    """Replace content between BUILD markers, inserting the markers if absent."""
    start, end = f"<!-- BUILD:{name} -->", f"<!-- /BUILD:{name} -->"
    block = f"{start}\n{content}\n{end}"
    if start in src:
        return re.sub(re.escape(start) + r".*?" + re.escape(end), lambda m: block, src, flags=re.S)
    return None, block  # caller handles first-time insertion


def build_index(clubs):
    path = os.path.join(ROOT, "index.html")
    src = open(path, encoding="utf-8").read()

    # 1. language attribute
    src = re.sub(r"<html(?:\s+lang=\"[^\"]*\")?>", '<html lang="en-GB">', src, count=1)

    # 2. head metadata + structured data
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebSite",
                "@id": SITE + "/#website",
                "url": SITE + "/",
                "name": SITE_NAME,
                "description": "A free directory of social clubs, community groups and "
                               "activities in Southend-on-Sea.",
                "inLanguage": "en-GB",
                "publisher": {"@id": SITE + "/#org"},
            },
            {
                "@type": "Organization",
                "@id": SITE + "/#org",
                "name": SITE_NAME,
                "url": SITE + "/",
                "description": "A community-run directory of clubs and groups in "
                               "Southend-on-Sea. Not a business - nothing is sold here.",
                "areaServed": {"@type": "City", "name": "Southend-on-Sea",
                               "address": {"@type": "PostalAddress", "addressRegion": "Essex",
                                           "addressCountry": "GB"}},
                "email": "j03qvj2nr@mozmail.com",
            },
            {
                "@type": "CollectionPage",
                "@id": SITE + "/#webpage",
                "url": SITE + "/",
                "name": "Southend Social Clubs & Community Groups",
                "isPartOf": {"@id": SITE + "/#website"},
                "inLanguage": "en-GB",
                "dateModified": TODAY,
            },
            ld_item_list([c for _, c in sort_clubs(clubs)],
                         "Social clubs and community groups in Southend-on-Sea",
                         SITE + "/"),
        ],
    }
    head_block = head_meta(
        "Southend Social Clubs & Community Groups | Southend Club Finder",
        "A free directory of social clubs, community groups and activities in "
        "Southend-on-Sea - for kids, families and adults. Updated regularly, all local.",
        SITE + "/",
    ) + '\n<script src="/ai-search.js" defer></script>\n' + ld_block(ld)

    r = inject(src, "HEAD", head_block)
    if isinstance(r, tuple):
        src = src.replace("</head>", r[1] + "\n</head>", 1)
    else:
        src = r

    # 3a. AI search bar, sitting between the hero text and the category nav.
    # The markup is static; ai-search.js wires up the behaviour after the app
    # has hydrated, and re-mounts itself if the app re-renders over it.
    ai_block = '''  <section style="max-width:1160px;margin:0 auto var(--space-4);padding:0 var(--space-4)">
    <div id="scf-ai" data-scf-ai style="background:var(--color-accent-100);border:1px solid var(--color-accent-200);border-radius:var(--radius-lg);padding:var(--space-4)"></div>
    <noscript><p class="text-muted" style="font-size:14px">Smart search needs JavaScript &ndash; use the filters below, or the full A&ndash;Z list at the bottom of the page.</p></noscript>
  </section>'''
    r = inject(src, "AISEARCH", ai_block)
    if isinstance(r, tuple):
        anchor = ("<!-- BUILD:CATNAV -->" if "<!-- BUILD:CATNAV -->" in src
                  else '  <section style="max-width:1160px;margin:0 auto;padding:0 var(--space-4)">')
        src = src.replace(anchor, r[1] + "\n\n  " + anchor.strip(), 1)
    else:
        src = r

    # 3. category navigation. Sits under the filter card rather than the hero -
    # the chips above already cover browsing, so this is the quieter, crawlable
    # route through to the per-category pages. Demoted, not removed.
    nav_block = ('  <section style="max-width:1160px;margin:var(--space-3) auto 0;padding:0 var(--space-4)">\n'
                 '    <span class="text-muted" style="font-size:12px;display:block;margin-bottom:6px">'
                 'Or open a category page:</span>\n'
                 '    ' + category_nav(depth=0, compact=True) + '\n  </section>')
    r = inject(src, "CATNAV", nav_block)
    if isinstance(r, tuple):
        src = src.replace('  <section style="max-width:1160px;margin:0 auto;padding:0 var(--space-4)">',
                          r[1] + '\n\n  <section style="max-width:1160px;margin:0 auto;padding:0 var(--space-4)">', 1)
    else:
        src = r

    # 4. crawlable static listing, before the footer
    r = inject(src, "STATIC", static_listing(clubs))
    if isinstance(r, tuple):
        src = src.replace("  <footer", r[1] + "\n\n  <footer", 1)
    else:
        src = r

    # 5. keep the app's club array in sync with clubs.json
    arr = ",\n    ".join(json.dumps(c, ensure_ascii=False) for c in clubs)
    src = re.sub(r"clubs = \[.*?\n  \];",
                 lambda m: "clubs = [\n    " + arr + "\n  ];",
                 src, count=1, flags=re.S)

    open(path, "w", encoding="utf-8").write(src)
    print("  index.html")


# --------------------------------------------------------------------------
# robots.txt + sitemap.xml
# --------------------------------------------------------------------------

def build_crawl_files():
    with open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8") as f:
        f.write(f"""User-agent: *
Allow: /

Sitemap: {SITE}/sitemap.xml
""")
    urls = [(SITE + "/", "1.0", "weekly")]
    urls += [(f"{SITE}/clubs/{c['slug']}/", "0.8", "weekly") for c in CATEGORIES]
    body = "\n".join(
        f"  <url>\n    <loc>{u}</loc>\n    <lastmod>{TODAY}</lastmod>\n"
        f"    <changefreq>{cf}</changefreq>\n    <priority>{p}</priority>\n  </url>"
        for u, p, cf in urls
    )
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + body + "\n</urlset>\n")
    print("  robots.txt\n  sitemap.xml")


# --------------------------------------------------------------------------

def main():
    clubs = json.load(open(os.path.join(ROOT, "clubs.json"), encoding="utf-8"))
    print(f"Building {len(clubs)} clubs across {len(CATEGORIES)} categories...")
    unknown = {c["cat"] for c in clubs} - set(CAT_BY_NAME)
    if unknown:
        raise SystemExit(f"ERROR: clubs.json has categories with no page defined: {unknown}")
    build_index(clubs)
    build_category_pages(clubs)
    build_crawl_files()
    missing = [c["name"] for c in clubs if not c.get("cost")]
    if missing:
        print(f"\nNote: no cost set for: {', '.join(missing)}")
    print("\nDone.")


if __name__ == "__main__":
    main()
