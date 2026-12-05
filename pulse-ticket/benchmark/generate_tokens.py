#!/usr/bin/env python3
"""
PulseTicket Benchmark Utility:
Registers N real-name users (each with a unique 18-digit ID card & bundled visitor)
and writes tokens.csv (token,visitorId,username) for Apache JMeter CSV Data Set Config.

Usage:
    python generate_tokens.py --base-url http://127.0.0.1:8080 --count 1000 --out tokens.csv
"""

import argparse
import concurrent.futures
import csv
import json
import sys
import urllib.error
import urllib.request


def post_json(url: str, payload: dict, token: str | None = None) -> dict:
    data = json.dumps(payload).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_json(url: str, token: str) -> dict:
    req = urllib.request.Request(
        url, headers={"Authorization": f"Bearer {token}"}, method="GET"
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def provision_user(base_url: str, idx: int, password: str) -> tuple[str, int, str]:
    username = f"bench_u_{idx:05d}"
    id_card = f"11010119900101{idx:04d}"
    reg_payload = {
        "username": username,
        "password": password,
        "nickname": f"压测游客{idx}",
        "phone": f"138{idx:08d}",
        "realName": f"压测游客{idx}",
        "idCard": id_card,
    }
    try:
        res = post_json(f"{base_url}/api/v1/auth/register", reg_payload)
        token = res["data"]["token"]
    except urllib.error.HTTPError as err:
        if err.code == 409:
            res = post_json(
                f"{base_url}/api/v1/auth/login",
                {"username": username, "password": password},
            )
            token = res["data"]["token"]
        else:
            raise

    visitors = get_json(f"{base_url}/api/v1/visitors", token)["data"]
    visitor_id = visitors[0]["id"]
    return token, visitor_id, username


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate PulseTicket JMeter tokens.csv")
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--count", type=int, default=1000)
    parser.add_argument("--workers", type=int, default=20)
    parser.add_argument("--password", default="Bench@2026")
    parser.add_argument("--out", default="tokens.csv")
    args = parser.parse_args()

    print(f"Provisioning {args.count} benchmark users against {args.base_url} ...")
    rows: list[tuple[str, int, str]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [
            pool.submit(provision_user, args.base_url.rstrip("/"), i, args.password)
            for i in range(1, args.count + 1)
        ]
        for done_idx, fut in enumerate(concurrent.futures.as_completed(futures), start=1):
            rows.append(fut.result())
            if done_idx % 200 == 0 or done_idx == args.count:
                print(f"  progress: {done_idx}/{args.count}")

    rows.sort(key=lambda r: r[2])
    with open(args.out, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["token", "visitorId", "username"])
        writer.writerows(rows)

    print(f"Done! Wrote {len(rows)} rows to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
