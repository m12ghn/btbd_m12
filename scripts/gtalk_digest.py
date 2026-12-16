#!/usr/bin/env python3
"""Gửi tổng hợp Báo cáo công việc vào GTalk, chạy trên máy trong mạng gọi được mbff.ghn.vn.

Ca 1 gửi từ 20:00 (báo cáo tạo 08:00-20:00), ca 2 gửi từ 08:00 (20:00 hôm trước - 08:00).
launchd gọi định kỳ; mỗi ca chỉ gửi 1 lần (ghi ở ~/.btbd/gtalk-state.json), lỗi thì lần sau thử lại.
Cấu hình: ~/.btbd/gtalk-digest.json (supabaseUrl, anonKey, pullKey, channelId). Token GTalk do gtalk.py tự đọc.
  --dry-run      chỉ in bản tin     --test  gửi ngay ca 1 hôm nay, không ghi trạng thái
  --mark-sent    đánh dấu ca gần nhất đã gửi (dùng khi mới cài)
"""
import json, os, subprocess, sys, urllib.request
from datetime import datetime, timedelta, timezone

HOME = os.path.expanduser("~")
CFG = f"{HOME}/.btbd/gtalk-digest.json"
STATE = f"{HOME}/.btbd/gtalk-state.json"
GTALK = f"{HOME}/.openclaw/workspace/hr/gtalk.py"
VN = timezone(timedelta(hours=7))


def latest_shift(now):
    """Ca gần nhất đã kết thúc: (ngày gửi, số ca)."""
    if now.hour >= 20:
        return now.date(), 1
    if now.hour >= 8:
        return now.date(), 2
    return now.date() - timedelta(days=1), 1


def digest(cfg, day, shift):
    req = urllib.request.Request(
        cfg["supabaseUrl"] + "/rest/v1/rpc/gtalk_pull",
        data=json.dumps({"p_key": cfg["pullKey"], "p_day": day.isoformat(), "p_shift": shift}).encode(),
        headers={"apikey": cfg["anonKey"], "Authorization": "Bearer " + cfg["anonKey"],
                 "Content-Profile": "btbd_m12", "Content-Type": "application/json"},
    )
    return json.load(urllib.request.urlopen(req, timeout=30))


def main():
    now = datetime.now(VN)
    day, shift = latest_shift(now)
    tag = f"{day.isoformat()}-{shift}"
    if "--mark-sent" in sys.argv:
        json.dump({"sent": tag}, open(STATE, "w"))
        return
    test = "--test" in sys.argv
    if test:
        day, shift = now.date(), 1
    elif "--dry-run" not in sys.argv and os.path.exists(STATE) and json.load(open(STATE)).get("sent") == tag:
        return
    cfg = json.load(open(CFG))
    text = digest(cfg, day, shift)
    if "--dry-run" in sys.argv:
        print(text)
        return
    r = subprocess.run([sys.executable, GTALK, "send-text", cfg["channelId"], text],
                       capture_output=True, text=True, timeout=90)
    if r.returncode != 0:
        # chỉ lấy dòng cuối (thông báo lỗi), không in lệnh hay token
        sys.exit(f"{now:%F %T} gửi ca {shift} lỗi: {((r.stdout + r.stderr).strip().splitlines() or ['?'])[-1][:300]}")
    if not test:
        json.dump({"sent": tag}, open(STATE, "w"))
    print(f"{now:%F %T} đã gửi ca {shift} ngày {day}")


if __name__ == "__main__":
    main()
