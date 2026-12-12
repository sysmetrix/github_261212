#!/usr/bin/env python3
"""data/places.json 검사 (표준 라이브러리만 사용).

검사 항목
  - 모든 장소에 region, name, desc 가 비어 있지 않은 문자열로 있는가
  - indoor 가 true 또는 false 인가
  - image 가 있으면 실제 이미지로 열리는가 (image 는 선택 항목)
      · image 가 있으면 imageCredit(작성자 · 라이선스)도 있어야 합니다
      · http(s) 주소: 응답이 200이고 Content-Type 이 image/* 여야 합니다
      · 상대 경로(예: images/placeholder.svg): 저장소에 그 파일이 있어야 합니다

실패하면 문제마다 한 줄씩 이유를 출력하고 종료 코드 1로 끝납니다.
GitHub Actions 에서는 ::error 주석으로도 보입니다.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_PATH = os.path.join("data", "places.json")
REQUIRED_TEXT = ("region", "name", "desc")
IMAGE_EXTS = (".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif")
TIMEOUT = 15

errors = []


def fail(path, label, message):
    errors.append(f"{label}: {message}")
    # GitHub Actions 에서 파일 옆에 빨간 주석으로 보이게 합니다
    print(f"::error file={path},title=데이터 검사 실패::{label}: {message}")


def check_remote_image(url):
    """이미지로 열리면 None, 아니면 이유를 돌려줍니다."""
    last = "알 수 없는 오류"
    use_get = False
    for _ in range(3):  # 일시적인 오류는 두 번까지 다시 해 봅니다
        time.sleep(0.3)  # 같은 서버에 연달아 요청하다 막히지 않도록
        try:
            method = "GET" if use_get else "HEAD"
            req = urllib.request.Request(url, method=method, headers={"User-Agent": "places-data-check/1.0"})
            with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
                ctype = (res.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                if res.status != 200:
                    return f"HTTP {res.status}"
                if not ctype.startswith("image/"):
                    return f"이미지가 아니에요 (Content-Type: {ctype or '없음'})"
                return None
        except urllib.error.HTTPError as e:
            if e.code in (403, 405, 501) and not use_get:
                use_get = True  # HEAD 를 받아 주지 않는 서버는 GET 으로 다시 확인
                last = f"HTTP {e.code}"
                continue
            if e.code in (429, 500, 502, 503, 504):
                last = f"HTTP {e.code}"
                time.sleep(3)
                continue
            return f"HTTP {e.code}"
        except Exception as e:  # 시간 초과, 이름 확인 실패 등
            last = f"열 수 없어요 ({type(e).__name__}: {e})"
    return last


def check_image(path, label, value):
    if not isinstance(value, str) or not value.strip():
        fail(path, label, "image 는 비어 있지 않은 문자열이어야 해요")
        return
    value = value.strip()
    if value.lower().startswith(("http://", "https://")):
        reason = check_remote_image(value)
        if reason:
            fail(path, label, f"image 주소가 이미지로 열리지 않아요: {value} → {reason}")
    elif value.lower().startswith("data:image/"):
        return
    else:
        local = os.path.join(ROOT, value.replace("/", os.sep))
        if not value.lower().endswith(IMAGE_EXTS):
            fail(path, label, f"image 파일 확장자가 이미지가 아니에요: {value}")
        elif not os.path.isfile(local):
            fail(path, label, f"image 파일이 저장소에 없어요: {value}")


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_PATH
    full = path if os.path.isabs(path) else os.path.join(ROOT, path)
    try:
        with open(full, encoding="utf-8") as f:
            data = json.load(f)
    except Exception as e:
        fail(path, "파일", f"JSON 으로 읽을 수 없어요: {e}")
        return finish(0)

    if not isinstance(data, dict) or not isinstance(data.get("places"), list):
        fail(path, "파일", '최상위에 "places" 목록이 있어야 해요')
        return finish(0)

    places = data["places"]
    for i, place in enumerate(places):
        if not isinstance(place, dict):
            fail(path, f"places[{i}]", "장소가 객체가 아니에요")
            continue
        name = place.get("name")
        label = f"places[{i}]" + (f" ({name})" if isinstance(name, str) and name.strip() else "")
        for key in REQUIRED_TEXT:
            value = place.get(key)
            if not isinstance(value, str) or not value.strip():
                fail(path, label, f"{key} 가 없거나 비어 있어요")
        if not isinstance(place.get("indoor"), bool):
            fail(path, label, f"indoor 는 true 또는 false 여야 해요 (지금 값: {place.get('indoor')!r})")
        if "image" in place:
            check_image(path, label, place["image"])
            credit = place.get("imageCredit")
            if not isinstance(credit, str) or not credit.strip():
                fail(path, label, "image 를 쓰려면 imageCredit(작성자 · 라이선스)도 적어야 해요")
    return finish(len(places))


def finish(count):
    if errors:
        print(f"\n검사 실패: 문제 {len(errors)}건")
        for line in errors:
            print(f"  - {line}")
        return 1
    print(f"검사 통과: 장소 {count}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
