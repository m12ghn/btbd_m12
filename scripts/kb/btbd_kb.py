#!/usr/bin/env python3
"""Tra cứu (chỉ đọc) lịch sử bảo trì trong app BTBD. Cấu hình: ~/.btbd/kb.json (supabaseUrl, anonKey, key)."""
import argparse, json, os, sys, urllib.request

a = argparse.ArgumentParser()
a.add_argument("--q", help="từ khoá (mọi từ phải khớp, không cần dấu)")
a.add_argument("--may", help="mã hoặc tên thiết bị, vd BT17")
a.add_argument("--tu", help="yyyy-mm-dd")
a.add_argument("--den", help="yyyy-mm-dd")
a.add_argument("--truc-ca", action="store_true", help="gồm cả phiếu trực ca")
a.add_argument("--limit", type=int, default=15)
o = a.parse_args()
try:
    c = json.load(open(os.path.expanduser("~/.btbd/kb.json")))
    req = urllib.request.Request(
        c["supabaseUrl"] + "/rest/v1/rpc/kb_search",
        data=json.dumps({"p_key": c["key"], "p_q": o.q, "p_asset": o.may, "p_from": o.tu, "p_to": o.den,
                         "p_truc_ca": o.truc_ca, "p_limit": o.limit}).encode(),
        headers={"apikey": c["anonKey"], "Authorization": "Bearer " + c["anonKey"],
                 "Content-Profile": "btbd_m12", "Content-Type": "application/json"})
    print(json.dumps(json.load(urllib.request.urlopen(req, timeout=30)), ensure_ascii=False, indent=1))
except Exception as e:  # không in cấu hình/mã
    print(json.dumps({"error": f"không tra được: {type(e).__name__} {getattr(e, 'code', '')}"}, ensure_ascii=False))
    sys.exit(1)
