#!/usr/bin/env python3
"""Gửi sự vụ được bấm nút 📨 trong app BTBD lên group Chuyên Án Cụm M12 bằng bot btbd. Chạy nền (launchd KeepAlive).
Cấu hình: ~/.btbd/kb.json (supabaseUrl, anonKey, key), ~/.btbd/tg-send.key. Token bot đọc từ openclaw.json."""
import json, os, subprocess, tempfile, time, urllib.request

H = os.path.expanduser
CHAT = "-5022237531"


def post(c, path, body, profile=True):
    h = {"apikey": c["anonKey"], "Authorization": "Bearer " + c["anonKey"], "Content-Type": "application/json"}
    if profile:
        h["Content-Profile"] = "btbd_m12"
    r = urllib.request.urlopen(urllib.request.Request(c["supabaseUrl"] + path, json.dumps(body).encode(), h), timeout=60).read()
    return json.loads(r) if r else None


def gui(method, fields, files=()):
    o = json.load(open(H("~/.openclaw/openclaw.json")))["channels"]["telegram"]["accounts"]["maintenance"]
    tok = o.get("botToken") or open(H(o["tokenFile"])).read().strip()
    cmd = ["curl", "-sS", "-m", "300", "-K", "-", "--form-string", f"chat_id={CHAT}"]
    for k, v in fields:
        cmd += ["--form-string", f"{k}={v}"]
    for k, f in files:
        cmd += ["-F", f"{k}=@{f}"]
    r = subprocess.run(cmd, input=f'url = "https://api.telegram.org/bot{tok}/{method}"\n', capture_output=True, text=True)
    d = json.loads(r.stdout or "{}")
    if not d.get("ok"):
        raise RuntimeError(d.get("description", "không kết nối được Telegram"))


def mot_su_vu(c, p):
    cap = f"Mã {p['ma']}\n└ Thời gian ghi nhận: {p['luc']}\n└ Nội dung: " + " - ".join(p["noi_dung"].split("\n"))
    cap = cap[:1000]
    items = post(c, "/functions/v1/btbd-kb-media", {"key": c["key"], "from": p["ngay"], "to": p["ngay"]}, False)["items"]
    ds = next((i["files"] for i in items if i["ma"] == p["ma"]), [])
    with tempfile.TemporaryDirectory() as tmp:
        files, bo = [], 0
        for m in ds:
            kind = "video" if m["type"].startswith("video") else "photo"
            path = os.path.join(tmp, os.path.basename(m["path"]))
            urllib.request.urlretrieve(m["url"], path)
            if os.path.getsize(path) > (49 if kind == "video" else 9) * 1024 * 1024:
                bo += 1
            else:
                files.append((kind, path))
        if bo:
            cap = cap[:900] + f"\n(Còn {bo} hình/video xem trong app BTBD)"
        if not files:
            gui("sendMessage", [("text", cap)])
        elif len(files) == 1:
            k, f = files[0]
            gui("sendPhoto" if k == "photo" else "sendVideo", [("caption", cap)], [(k, f)])
        else:
            media = [{"type": k, "media": f"attach://f{i}", **({"caption": cap} if i == 0 else {})} for i, (k, _) in enumerate(files)]
            gui("sendMediaGroup", [("media", json.dumps(media, ensure_ascii=False))], [(f"f{i}", f) for i, (_, f) in enumerate(files)])


def main():
    while True:
        try:
            c = json.load(open(H("~/.btbd/kb.json")))
            key = open(H("~/.btbd/tg-send.key")).read().strip()
            for p in post(c, "/rest/v1/rpc/tg_claim", {"p_key": key}):
                err = None
                try:
                    mot_su_vu(c, p)
                except Exception as e:  # không in URL/token
                    err = str(e) if isinstance(e, RuntimeError) else type(e).__name__
                print(time.strftime("%F %T"), p["ma"], err or "da gui", flush=True)
                post(c, "/rest/v1/rpc/tg_done", {"p_key": key, "p_id": p["id"], "p_error": err})
        except Exception as e:
            print(time.strftime("%F %T"), "loi vong lap:", type(e).__name__, flush=True)
            time.sleep(50)
        time.sleep(10)


if __name__ == "__main__":
    main()
