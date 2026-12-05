#!/usr/bin/env python3
"""
PulseTicket Million-Row SQL Tuning Experiment Runner.
Requires backend running with SPRING_PROFILES_ACTIVE=dev,bench against MySQL 8.0.

Usage:
    python run_sql_tuning_experiment.py --base-url http://127.0.0.1:8080 --seed-count 1000000 --offset 800000
"""

import argparse
import json
import statistics
import urllib.request


def request_json(method: str, url: str, payload: dict | None = None, token: str | None = None) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=300) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    parser = argparse.ArgumentParser(description="Run PulseTicket deep pagination SQL tuning comparison")
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--admin-user", default="admin")
    parser.add_argument("--admin-pass", default="Pulse@2026")
    parser.add_argument("--slot-id", type=int, default=1)
    parser.add_argument("--seed-count", type=int, default=1000000)
    parser.add_argument("--skip-seed", action="store_true")
    parser.add_argument("--offset", type=int, default=800000)
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--rounds", type=int, default=10)
    args = parser.parse_args()

    base = args.base_url.rstrip("/")
    login = request_json("POST", f"{base}/api/v1/auth/login", {
        "username": args.admin_user,
        "password": args.admin_pass,
    })
    token = login["data"]["token"]

    if not args.skip_seed:
        print(f"Seeding {args.seed_count} historical orders into slot {args.slot_id}...")
        seed_res = request_json(
            "POST",
            f"{base}/api/bench/orders/seed?spotId=1&slotId={args.slot_id}&count={args.seed_count}&batchSize=50000",
            token=token,
        )
        print("Seed summary:", json.dumps(seed_res["data"], ensure_ascii=False))

    # Measure legacy OFFSET, Deferred Join, and Cursor Seek over N rounds
    legacy_ms, deferred_ms, cursor_ms = [], [], []
    last_id_for_cursor = args.offset

    for r in range(args.rounds):
        l_res = request_json(
            "GET",
            f"{base}/api/bench/orders/scan-legacy?slotId={args.slot_id}&offset={args.offset}&limit={args.limit}",
        )["data"]
        legacy_ms.append(l_res["elapsedMs"])
        if r == 0 and l_res.get("firstId"):
            last_id_for_cursor = max(1, int(l_res["firstId"]) - 1)

        d_res = request_json(
            "GET",
            f"{base}/api/bench/orders/scan-deferred?slotId={args.slot_id}&offset={args.offset}&limit={args.limit}",
        )["data"]
        deferred_ms.append(d_res["elapsedMs"])

        c_res = request_json(
            "GET",
            f"{base}/api/bench/orders/scan-cursor?slotId={args.slot_id}&lastId={last_id_for_cursor}&limit={args.limit}",
        )["data"]
        cursor_ms.append(c_res["elapsedMs"])

    explain = request_json(
        "GET",
        f"{base}/api/bench/orders/explain?slotId={args.slot_id}&offset={args.offset}&limit={args.limit}&lastId={last_id_for_cursor}",
    )["data"]

    print("\n### Deep Pagination Benchmark Results (ms)")
    print("| Strategy | Avg (ms) | Min (ms) | Max (ms) |")
    print("|---|---:|---:|---:|")
    for label, samples in [
        (f"Legacy OFFSET ({args.offset}, {args.limit})", legacy_ms),
        (f"Deferred Join ({args.offset}, {args.limit})", deferred_ms),
        (f"Cursor Seek (id > {last_id_for_cursor})", cursor_ms),
    ]:
        print(f"| {label} | {statistics.mean(samples):.2f} | {min(samples):.2f} | {max(samples):.2f} |")

    print("\n### EXPLAIN Plans")
    print(json.dumps(explain, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
