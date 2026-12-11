#!/usr/bin/env python3
"""Weekly site report: broken links and pricing-page changes, as CSV files.

Runs two Kelvarion Actors on Apify and writes plain CSV files you can open in
Excel, or in Google Sheets with File > Import (or from a Drive-synced folder).

  Broken links:  https://apify.com/kelvarion/sitemap-broken-link-crawler
                 $0.005 per run + $0.002 per page (100 pages = $0.205)
  Pricing pages: https://apify.com/kelvarion/saas-pricing-changelog-monitor
                 $0.01 per page checked + $0.02 per page that changed

Costs are billed to your own Apify account. The runs are capped with
maxTotalChargeUsd. Python 3.9 or newer, no packages to install.

  export APIFY_TOKEN=...            # your Apify API token
  python weekly_site_report.py https://example.com https://example.com/pricing https://example.org/pricing

The first argument is the site to crawl. Every further argument is a pricing or
changelog page to watch. The first run only saves a baseline for each page;
changes appear from the second run on, so run it on a schedule (for example
every Monday).

Files written to ./reports (or REPORT_DIR):
  broken-links-YYYY-MM-DD.csv   one row per broken link
  pricing-checks-YYYY-MM-DD.csv one row per pricing page checked
  pricing-history.csv           grows by one row per detected change; chart it in a sheet
"""
import csv
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

API = os.environ.get("APIFY_API_BASE", "https://api.apify.com/v2")  # only changed for tests
MAX_PAGES = int(os.environ.get("MAX_PAGES", "100"))


def run_actor(name, actor_input, max_charge_usd):
    """Run an Actor and wait for it. The synchronous call is limited to 300 seconds."""
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        sys.exit("Set APIFY_TOKEN first.")
    url = f"{API}/acts/kelvarion~{name}/run-sync-get-dataset-items?maxTotalChargeUsd={max_charge_usd}"
    request = urllib.request.Request(
        url,
        data=json.dumps(actor_input).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=310) as response:
            return json.load(response)
    except urllib.error.HTTPError as err:
        sys.exit(f"{name}: HTTP {err.code} {err.read().decode(errors='replace')[:300]}")


def broken_link_rows(pages):
    rows = []
    for page in pages:
        if page.get("error") or (page.get("httpStatus") or 0) >= 400:
            rows.append([page["url"], page["url"], "page", page.get("error") or f"HTTP {page['httpStatus']}"])
        for link in page.get("brokenInternalLinks") or []:
            rows.append([page["url"], link["url"], "internal", link.get("error") or f"HTTP {link.get('status')}"])
        for link in page.get("brokenExternalLinks") or []:
            # Large sites often answer checkers with 403, 429 or 999 although the page works.
            if link.get("status") in (404, 410) or 500 <= (link.get("status") or 0) < 600:
                rows.append([page["url"], link["url"], "external", f"HTTP {link['status']}"])
    return rows


def pricing_rows(results, today):
    return [
        [
            today,
            r["url"],
            r.get("title") or "",
            r["status"],
            r.get("changeSummary") or "",
            ", ".join(r.get("addedPriceTokens") or []),
            ", ".join(r.get("removedPriceTokens") or []),
            r.get("error") or "",
        ]
        for r in results
    ]


def write_csv(path, header, rows, append=False):
    new_file = not path.exists() or not append
    # utf-8-sig adds a byte-order mark so Excel and Sheets read accents and symbols correctly.
    with open(path, "a" if append else "w", newline="", encoding="utf-8-sig" if new_file else "utf-8") as handle:
        writer = csv.writer(handle)
        if new_file:
            writer.writerow(header)
        writer.writerows(rows)


def main(argv):
    if not argv:
        sys.exit("Usage: weekly_site_report.py SITE_URL [PRICING_PAGE_URL ...]")
    if not os.environ.get("APIFY_TOKEN"):
        sys.exit("Set APIFY_TOKEN first.")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")  # old Windows consoles cannot print every symbol
    site, pricing_urls = argv[0], argv[1:]
    today = date.today().isoformat()
    out = Path(os.environ.get("REPORT_DIR", "reports"))
    out.mkdir(parents=True, exist_ok=True)

    pages = run_actor(
        "sitemap-broken-link-crawler",
        {"startUrl": site, "crawlMode": "sitemap_and_links", "maxPages": MAX_PAGES},
        max_charge_usd=round(0.005 + 0.002 * MAX_PAGES + 0.05, 2),
    )
    if not pages:
        sys.exit("The crawl returned no pages.")
    links = broken_link_rows(pages)
    write_csv(out / f"broken-links-{today}.csv", ["page", "link", "kind", "problem"], links)
    print(f"Crawled {len(pages)} pages, found {len(links)} broken links.")

    if pricing_urls:
        results = run_actor(
            "saas-pricing-changelog-monitor",
            {"urls": pricing_urls},
            max_charge_usd=round(0.03 * len(pricing_urls) + 0.05, 2),
        )
        rows = pricing_rows(results, today)
        header = ["date", "url", "title", "status", "summary", "added_prices", "removed_prices", "error"]
        write_csv(out / f"pricing-checks-{today}.csv", header, rows)
        changed = [row for row in rows if row[3] == "changed"]
        write_csv(out / "pricing-history.csv", header, changed, append=True)
        errors = [row for row in rows if row[3] == "error"]
        print(f"Checked {len(rows)} pricing pages: {len(changed)} changed, {len(errors)} could not be checked.")
        for row in changed:
            print(f"  {row[1]}: {row[4]}")

    print(f"Files are in {out.resolve()}")


if __name__ == "__main__":
    main(sys.argv[1:])
