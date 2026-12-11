#!/usr/bin/env python3
"""Send the sample "pricing page changed" event to your own Make or Zapier webhook.

Make and Zapier need to see one real example before they can offer the fields
(title, url, addedPriceTokens ...) in later steps. This sends exactly one POST
with the sample file next to this script. Nothing else is contacted.

  python send_test_event.py https://hook.eu1.make.com/your-hook-id
  python send_test_event.py https://hooks.zapier.com/hooks/catch/123/abc

Python 3.9 or newer, no packages to install. The address must be HTTPS
(http://localhost is allowed for testing the script itself).
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

SAMPLE = Path(__file__).with_name("sample-payload.json")


def send(url, payload=None):
    parsed = urlparse(url)
    local = parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1")
    if parsed.scheme != "https" and not local:
        raise ValueError("The webhook address must start with https://")
    body = json.dumps(payload or json.loads(SAMPLE.read_text(encoding="utf-8"))).encode()
    request = urllib.request.Request(
        url, data=body, headers={"Content-Type": "application/json"}, method="POST"
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.status, response.read().decode(errors="replace")[:200]


def main(argv):
    if len(argv) != 1:
        sys.exit("Usage: send_test_event.py WEBHOOK_URL")
    try:
        status, text = send(argv[0])
    except ValueError as err:
        sys.exit(str(err))
    except urllib.error.HTTPError as err:
        sys.exit(f"The webhook answered HTTP {err.code}. Check the address.")
    except urllib.error.URLError as err:
        sys.exit(f"Could not reach the webhook: {err.reason}")
    print(f"Sent. The webhook answered HTTP {status}: {text}")


if __name__ == "__main__":
    main(sys.argv[1:])
