#!/usr/bin/env python3
"""Gửi tổng hợp Báo cáo công việc vào GTalk, chạy trên máy trong mạng gọi được mbff.ghn.vn.

Ca 1 gửi từ 20:00 (báo cáo tạo 08:00-20:00), ca 2 gửi từ 08:00 (20:00 hôm trước - 08:00).
launchd gọi định kỳ; mỗi ca chỉ gửi 1 lần (ghi ở ~/.btbd/gtalk-state.json), lỗi thì lần sau thử lại.
Cấu hình: ~/.btbd/gtalk-digest.json (supabaseUrl, anonKey, pullKey, channelId). Token GTalk do gtalk.py tự đọc,
hoặc lấy từ ~/.btbd/oa.json nếu kênh thuộc OA khác.
  --dry-run      chỉ in bản tin     --test  gửi ngay ca 1 hôm nay, không ghi trạng thái
  --mark-sent    đánh dấu ca gần nhất đã gửi (dùng khi mới cài)
"""
import json, os, sys, urllib.request
from datetime import datetime, timedelta, timezone

HOME = os.path.expanduser("~")
CFG = f"{HOME}/.btbd/gtalk-digest.json"
STATE = f"{HOME}/.btbd/gtalk-state.json"
GTALK = f"{HOME}/.openclaw/workspace/hr/gtalk.py"
OA = f"{HOME}/.btbd/oa.json"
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


def sender():
    """Dùng gtalk.py có sẵn; nếu có ~/.btbd/oa.json (username, password) thì gửi bằng OA đó."""
    sys.path.insert(0, os.path.dirname(GTALK))
    import gtalk
    if os.path.exists(OA):
        base, oa = gtalk._cfg, json.load(open(OA))
        gtalk._cfg = lambda: {**base(), **oa}
    return gtalk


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
    try:
        sender().send_text(cfg["channelId"], text)
    except Exception as e:  # thông báo lỗi của API, không chứa token
        sys.exit(f"{now:%F %T} gửi ca {shift} lỗi: {str(e)[:300]}")
    if not test:
        json.dump({"sent": tag}, open(STATE, "w"))
    print(f"{now:%F %T} đã gửi ca {shift} ngày {day}")


if __name__ == "__main__":
    main()
